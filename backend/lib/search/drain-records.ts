import { searchIndexes, searchOutbox } from "@schema";

import { db } from "@/server/database";

import { deliverChanges } from "./deliver-changes";
import type { IndexRow } from "./index-row";
import { readIndexSpec } from "./index-spec";
import { reconcileRecords } from "./reconcile-records";
import { recordRows } from "./record-rows";
import { seedRecords } from "./seed-records";
import type { SyncRun } from "./sync-run";
import type { IndexSpec } from "./types";

/** How often every record of a filled index is queued and compared again. */
const SWEEP_MS = 3_600_000;

type Page = Awaited<ReturnType<typeof seedRecords>>;

function recordsSpec(row: IndexRow): Extract<IndexSpec, { kind: "records" }> {
  const spec = readIndexSpec(row.spec);
  const isOwn =
    spec.kind === "records" &&
    spec.instance === row.instance &&
    spec.workspaceId === row.workspaceId;
  if (!isOwn) throw new Error("Wrong workspace");
  return spec;
}

const isQueueEmpty = async (row: IndexRow): Promise<boolean> => {
  const waiting = await db.select().from(searchOutbox).where(recordRows.queue(row)).limit(1);
  return waiting.length === 0;
};

/** How far the first fill, or the sweep of a filled index, got with this page. */
async function progressAfter(
  row: IndexRow,
  page: Page,
  { now, report }: SyncRun,
): Promise<Partial<IndexRow>> {
  if (row.filledAt) {
    return page.end ? { sweepAfter: "", syncedAt: new Date(now) } : { sweepAfter: page.last };
  }
  if (!page.end || !(await isQueueEmpty(row))) return { fillAfter: page.last };
  report.ready += 1;
  const at = new Date(now);
  return { fillAfter: page.last, status: "ready", filledAt: at, syncedAt: at };
}

/** Creates the instance of an index that has none yet. */
async function createInstance(row: IndexRow, spec: IndexSpec, run: SyncRun): Promise<void> {
  if (row.status !== "pending") return;
  await run.backend.ensure(spec);
  await db.update(searchIndexes).set({ status: "building" }).where(recordRows.index(row));
  run.report.created += 1;
}

/** One step of the records index of one workspace: creates it, queues what it still has to read and sends the changes that are due. */
export async function drainRecords(row: IndexRow, run: SyncRun): Promise<void> {
  const { backend, now } = run;
  const spec = recordsSpec(row);
  await createInstance(row, spec, run);
  const items = backend.records?.(row.instance);
  if (!items) throw new Error("Search item storage unavailable");
  const isSweep = row.filledAt !== null && now - (row.syncedAt?.getTime() ?? 0) >= SWEEP_MS;
  const page = !row.filledAt || isSweep ? await seedRecords(row, now) : undefined;
  const lastError = await deliverChanges({ row, spec, items }, run);
  const verifyPage = isSweep ? await reconcileRecords(row, items, now) : row.verifyPage;
  const progress = page ? await progressAfter(row, page, run) : {};
  await db
    .update(searchIndexes)
    .set({ lastError, verifyPage, ...progress })
    .where(recordRows.index(row));
}
