import { databaseGrants, databaseInstances, databases } from "@schema";
import { and, asc, eq, gt, inArray } from "void/db";

import { db } from "@/server/database";

/**
 * Where the data of a database lives: one D1 database of its own per AgenticID database, created and queried through
 * Cloudflare's REST API with a dedicated D1-only token (a Worker binding cannot open a database created after the
 * deploy). The D1 UUID always comes from database_instances after the caller was authorized, never from a request,
 * and the token and the SQL stay on the server.
 *
 * Two implementations: the REST one (production, current-store.ts) and an in-memory one for tests
 * (backend/tests/support/memory-d1.ts), set with installDatabases() of backend/tests/support/stores.ts.
 */
import { notFound } from "../api/problem";
import { logFailure } from "../log-failure";
import { grantApplies } from "./access";
import type { Who } from "./access";
import { isCustomerInstance } from "./customer-d1";
import { pageStore } from "./page-store";

export * from "./customer-d1";

const NAVIGATION_TIMEOUT_MS = 3000;

function tableOf({ key, label }: Record<string, unknown>): { key: string; label: string } {
  if (typeof key !== "string" || typeof label !== "string") {
    throw new TypeError("Invalid table metadata");
  }
  return { key, label };
}

/** Resolve grants and D1 mappings together. Only the mapped, ready databases on this page can be queried. */
export async function navigationPage(
  who: Who,
  options: {
    databaseId?: string | undefined;
    cursor?: string | undefined;
    limit?: number | undefined;
  },
) {
  const limit = options.limit ?? 25;
  const granted = db
    .select({ id: databaseGrants.databaseId })
    .from(databaseGrants)
    .where(and(eq(databaseGrants.workspaceId, who.workspaceId), grantApplies(who)));
  const rows = await db
    .select({
      instanceUuid: databaseInstances.instanceUuid,
      physicalName: databaseInstances.physicalName,
      id: databases.id,
      status: databaseInstances.status,
      uuid: databaseInstances.d1Uuid,
    })
    .from(databases)
    .innerJoin(
      databaseInstances,
      and(
        eq(databaseInstances.workspaceId, databases.workspaceId),
        eq(databaseInstances.databaseId, databases.id),
      ),
    )
    .where(
      and(
        eq(databases.workspaceId, who.workspaceId),
        eq(databases.status, "active"),
        inArray(databases.id, granted),
        options.databaseId ? eq(databases.id, options.databaseId) : undefined,
        options.cursor ? gt(databases.id, options.cursor) : undefined,
      ),
    )
    .orderBy(asc(databases.id))
    .limit(limit + 1);
  if (options.databaseId && rows.length === 0) throw notFound();
  const page = rows.slice(0, limit);
  const allowed = new Set(
    page.flatMap((r) => (r.status === "ready" && r.uuid && isCustomerInstance(r) ? [r.uuid] : [])),
  );
  // Each catalog lives in its own D1. Bound the whole page so one slow store cannot hold the others indefinitely.
  const store = pageStore(allowed, NAVIGATION_TIMEOUT_MS);
  const entries = await Promise.all(
    page.map(async ({ id, uuid, status }) => {
      const unavailable = {
        id,
        state: "unavailable" as const,
        tables: [],
        can: { open: false, retry: true },
      };
      if (!store || status !== "ready" || !uuid) return unavailable;
      try {
        const [result] = await store.batch(uuid, [
          {
            sql: 'SELECT "key", "label" FROM "_ag_tables" WHERE "archived_at" IS NULL ORDER BY "position", "key"',
          },
        ]);
        if (!result) return unavailable;
        const tables = result.map((row) => tableOf(row));
        return { id, state: "ready" as const, tables, can: { open: true, retry: false } };
      } catch (error) {
        logFailure("A database could not list its tables")(error);
        return unavailable;
      }
    }),
  );
  return { databases: entries, next: rows.length > limit ? page[limit - 1]!.id : null };
}
