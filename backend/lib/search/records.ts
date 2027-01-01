/** PostgreSQL triggers queue keys in the transaction. Only this job contacts the index. */
import { searchIndexes } from "@schema";
import { and, asc, eq, sql } from "void/db";

import { db } from "@/server/database";

import { errorKind } from "../error-kind";
import { connectedFor } from "./connected-for";
import { drainRecords } from "./drain-records";
import { ensureRecordsIndex } from "./ensure-records-index";
import { RECORDS } from "./index-row";
import type { IndexRow } from "./index-row";
import { recordRows } from "./record-rows";
import type { SyncRun } from "./sync-run";

/** Workspaces handled in one run. */
const MAX_WORKSPACES = 6;
/** Another run may take the same workspace after this long. */
const LEASE_MS = 50_000;

async function isLeased(row: IndexRow, now: number): Promise<boolean> {
  const lease = await db
    .update(searchIndexes)
    .set({ sweptAt: new Date(now) })
    .where(
      and(
        recordRows.index(row),
        sql`(${searchIndexes.sweptAt} IS NULL OR ${searchIndexes.sweptAt} <= ${now - LEASE_MS})`,
      ),
    )
    .returning({ id: searchIndexes.id });
  return lease.length > 0;
}

async function sendWorkspace(existing: IndexRow, run: SyncRun): Promise<void> {
  const row =
    existing.signature === RECORDS ? existing : await ensureRecordsIndex(existing.workspaceId);
  if (row.signature !== RECORDS || !(await isLeased(row, run.now))) return;
  try {
    await drainRecords(row, run);
  } catch (error) {
    run.report.failed += 1;
    const lastError = `Record sync will retry: ${errorKind(error)}`;
    await db.update(searchIndexes).set({ lastError }).where(recordRows.index(row));
  }
}

/** Sends the queued record changes of the workspaces that waited longest. */
export async function sendRecords(run: SyncRun): Promise<void> {
  const indexes = await db
    .select()
    .from(searchIndexes)
    .where(and(eq(searchIndexes.kind, "records"), eq(searchIndexes.sourceId, "")))
    .orderBy(sql`${searchIndexes.sweptAt} ASC NULLS FIRST`, asc(searchIndexes.id));
  const connected = indexes.filter((row) => connectedFor(row.workspaceId));
  for (const row of connected.slice(0, MAX_WORKSPACES)) await sendWorkspace(row, run);
}
