import { searchIndexes } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import type { Opened } from "../databases/access";
import { loadCatalog } from "../databases/load-catalog";
import type { TableDef } from "../databases/load-catalog";
import { ready } from "../databases/ready";
import { searchBackend } from "./backend";
import { digest } from "./digest";
import type { IndexRow, IndexSource } from "./index-row";
import { needsRebuild } from "./needs-rebuild";
import { provisionIndex } from "./provision-index";
import { renewChecked } from "./renew-checked";
import { tableQuery } from "./table-query";

const MINUTE_MS = 60_000;
/** A table's index is re-checked at most this often (a changed table is noticed on the first search after it). */
const RECONCILE_MS = 10 * MINUTE_MS;

async function indexesOf({ database }: Opened): Promise<IndexRow[]> {
  const rows = await db
    .select()
    .from(searchIndexes)
    .where(
      and(eq(searchIndexes.workspaceId, database.workspaceId), eq(searchIndexes.kind, "table")),
    );
  return rows.filter((row) => row.sourceId.startsWith(`${database.id}/`));
}

async function wasCheckedLately(workspaceId: string, have: IndexRow[]): Promise<boolean> {
  const backend = await searchBackend(workspaceId);
  if (have.length === 0 || have.some((row) => needsRebuild(row, backend))) return false;
  const newest = Math.max(0, ...have.map((row) => row.updatedAt.getTime()));
  return Date.now() - newest < RECONCILE_MS;
}

async function tableSource(
  { database }: Opened,
  d1: string,
  table: TableDef,
): Promise<IndexSource | null> {
  const built = table.archived ? null : tableQuery(table);
  if (!built) return null;
  const { workspaceId } = database;
  return {
    workspaceId,
    kind: "table",
    sourceId: `${database.id}/${table.key}`,
    signature: await digest(built.query),
    specFor: (instance) => ({
      kind: "table",
      instance,
      workspaceId,
      d1,
      query: built.query,
      table: table.key,
      columns: built.columns,
    }),
  };
}

/**
 * Brings the indexes of a database's tables in line with its catalog (one per table with text fields). Throttled: it reads the
 * catalog only when no table has an index yet or the newest one is older than RECONCILE_MS.
 */
export async function ensureTableIndexes(opened: Opened): Promise<void> {
  const { workspaceId } = opened.database;
  const have = await indexesOf(opened);
  if (await wasCheckedLately(workspaceId, have)) return;
  const checked = new Date();
  const live = await ready(opened);
  const catalog = await loadCatalog(live);
  const unchanged: IndexRow[] = [];
  for (const table of catalog.tables) {
    const source = await tableSource(opened, live.uuid, table);
    if (!source) continue;
    const row = await provisionIndex(source);
    const before = have.find((index) => index.id === row.id);
    if (before && row.status === "ready" && before.signature === row.signature) {
      unchanged.push(before);
    }
  }
  await renewChecked(workspaceId, unchanged, checked);
}
