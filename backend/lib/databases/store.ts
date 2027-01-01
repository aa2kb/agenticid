import { databaseGrants, databaseInstances, databases } from "@schema";
import { and, asc, eq, gt, inArray } from "void/db";
import { env } from "void/env";

import { db } from "@/server/database";

/**
 * Where the data of a database lives: one D1 database of its own per AgenticID database, created and queried through
 * Cloudflare's REST API with a dedicated D1-only token (a Worker binding cannot open a database created after the
 * deploy). The D1 UUID always comes from database_instances after the caller was authorized, never from a request,
 * and the token and the SQL stay on the server.
 *
 * Two implementations: the REST one (production) and an in-memory one for tests (backend/tests/support/memory-d1.ts), set with
 * useStore().
 */
import { notFound } from "../api/problem";
import { grantApplies } from "./access";
import type { Who } from "./access";
import { isCustomerInstance, protectStore, restStore } from "./customer-d1";
import type { DatabaseStore } from "./customer-d1";

export * from "./customer-d1";

let override: DatabaseStore | null = null;

/** Tests set the store; pass null to go back to the configured one. */
export const useStore = (store: DatabaseStore | null) => {
  override = store && protectStore(store);
};

const identity = {
  instanceUuid: databaseInstances.instanceUuid,
  physicalName: databaseInstances.physicalName,
};

export function databaseStore(): DatabaseStore | null {
  if (override) return override;
  if (env.D1_ACCOUNT_ID && env.D1_API_TOKEN) {
    return restStore(env.D1_ACCOUNT_ID, env.D1_API_TOKEN, async (uuid) => {
      const [row] = await db
        .select(identity)
        .from(databaseInstances)
        .where(eq(databaseInstances.d1Uuid, uuid))
        .limit(1);
      return row !== undefined && isCustomerInstance(row);
    });
  }
  return null;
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
      ...identity,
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
  const store =
    override ??
    (env.D1_ACCOUNT_ID && env.D1_API_TOKEN && allowed.size > 0
      ? restStore(
          env.D1_ACCOUNT_ID,
          env.D1_API_TOKEN,
          async (uuid) => allowed.has(uuid),
          AbortSignal.timeout(3000),
        )
      : null);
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
        const tables = result.map(({ key, label }) => {
          if (typeof key !== "string" || typeof label !== "string") {
            throw new Error("Invalid table metadata");
          }
          return { key, label };
        });
        return { id, state: "ready" as const, tables, can: { open: true, retry: false } };
      } catch {
        return unavailable;
      }
    }),
  );
  return { databases: entries, next: rows.length > limit ? page[limit - 1]!.id : null };
}
