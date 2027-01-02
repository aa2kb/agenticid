import { databaseGrants, databaseInstances, databases } from "@schema";
import { and, asc, eq, gt, inArray } from "void/db";
import { z } from "zod";

import { db } from "@/server/database";

import { notFound } from "../api/not-found";
import { logFailure } from "../log-failure";
import type { InstanceRow, Who } from "./access";
import { isCustomerInstance } from "./customer-instance";
import { grantApplies } from "./grant-applies";
import { pageStore } from "./page-store";
import type { DatabaseStore } from "./store";

export type NavigationQuery = {
  databaseId?: string | undefined;
  cursor?: string | undefined;
  limit?: number | undefined;
};
type NavigationTable = { key: string; label: string };
export type NavigationEntry = {
  id: string;
  state: "ready" | "unavailable";
  tables: NavigationTable[];
  can: { open: boolean; retry: boolean };
};
export type NavigationPage = { databases: NavigationEntry[]; next: string | null };
type Mapped = Pick<InstanceRow, "instanceUuid" | "physicalName" | "status"> & {
  id: string;
  uuid: string | null;
};

const DEFAULT_LIMIT = 25;
const TIMEOUT_MS = 3000;
const TABLES_SQL =
  'SELECT "key", "label" FROM "_ag_tables" WHERE "archived_at" IS NULL ORDER BY "position", "key"';

const navigationTable = z.object({ key: z.string(), label: z.string() });

/** The active databases this caller may see, with their D1 mappings: one more than the page holds. */
async function findMapped(who: Who, query: NavigationQuery, limit: number): Promise<Mapped[]> {
  const granted = db
    .select({ id: databaseGrants.databaseId })
    .from(databaseGrants)
    .where(and(eq(databaseGrants.workspaceId, who.workspaceId), grantApplies(who)));
  return db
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
        query.databaseId ? eq(databases.id, query.databaseId) : undefined,
        query.cursor ? gt(databases.id, query.cursor) : undefined,
      ),
    )
    .orderBy(asc(databases.id))
    .limit(limit + 1);
}

/** One database's tables. A database that cannot answer is unavailable; the others on the page still show theirs. */
async function readEntry(
  store: DatabaseStore | null,
  { id, uuid, status }: Mapped,
): Promise<NavigationEntry> {
  const unavailable: NavigationEntry = {
    id,
    state: "unavailable",
    tables: [],
    can: { open: false, retry: true },
  };
  if (!store || status !== "ready" || !uuid) return unavailable;
  try {
    const [result] = await store.batch(uuid, [{ sql: TABLES_SQL }]);
    if (!result) return unavailable;
    const tables = result.map((row) => navigationTable.parse(row));
    return { id, state: "ready", tables, can: { open: true, retry: false } };
  } catch (error) {
    logFailure("A database could not list its tables")(error);
    return unavailable;
  }
}

/** Resolve grants and D1 mappings together. Only the mapped, ready databases on this page can be queried. */
export async function navigationPage(who: Who, query: NavigationQuery): Promise<NavigationPage> {
  const limit = query.limit ?? DEFAULT_LIMIT;
  const rows = await findMapped(who, query, limit);
  if (query.databaseId && rows.length === 0) throw notFound();
  const page = rows.slice(0, limit);
  const allowed = new Set(
    page.flatMap((row) =>
      row.status === "ready" && row.uuid && isCustomerInstance(row) ? [row.uuid] : [],
    ),
  );
  // Each catalog lives in its own D1. Bound the whole page so one slow store cannot hold the others indefinitely.
  const store = pageStore(allowed, TIMEOUT_MS);
  const entries = await Promise.all(page.map(async (row) => readEntry(store, row)));
  return { databases: entries, next: rows.length > limit ? (page.at(-1)?.id ?? null) : null };
}
