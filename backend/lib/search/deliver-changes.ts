import { searchOutbox } from "@schema";
import { and, asc, lte } from "void/db";

import { db } from "@/server/database";

import { errorKind } from "../error-kind";
import { currentText } from "./current";
import { deliverRecord } from "./deliver-record";
import type { IndexRow } from "./index-row";
import { recordRows } from "./record-rows";
import type { RecordTask } from "./record-rows";
import type { SyncRun } from "./sync-run";
import type { IndexSpec, RecordItems } from "./types";

/** Changes handled in one run of one workspace. */
const BATCH = 20;
const FIRST_RETRY_MS = 60_000;
const LAST_RETRY_MS = 3_600_000;
const MAX_DOUBLINGS = 6;

const retryDelay = (attempts: number): number =>
  Math.min(LAST_RETRY_MS, FIRST_RETRY_MS * 2 ** Math.min(MAX_DOUBLINGS, attempts));

async function retryLater(task: RecordTask, lastError: string, now: number): Promise<void> {
  await db
    .update(searchOutbox)
    .set({
      attempts: task.attempts + 1,
      lastError,
      nextAttemptAt: now + retryDelay(task.attempts),
    })
    .where(recordRows.task(task));
}

/** What the changes are delivered to: the index, its definition and its items. */
type Target = {
  row: IndexRow;
  spec: Extract<IndexSpec, { kind: "records" }>;
  items: RecordItems;
};

/** Delivers the changes that are due, and says what went wrong last ("" when nothing did). */
export async function deliverChanges(
  { row, spec, items }: Target,
  { now, report }: SyncRun,
): Promise<string> {
  const changes = await db
    .select()
    .from(searchOutbox)
    .where(and(recordRows.queue(row), lte(searchOutbox.nextAttemptAt, now)))
    .orderBy(asc(searchOutbox.nextAttemptAt), asc(searchOutbox.itemKey))
    .limit(BATCH);
  const live = await currentText(
    spec,
    changes.map((task) => task.itemKey),
  );
  let problem = "";
  for (const task of changes) {
    try {
      await deliverRecord({ row, items, task, doc: live.get(task.itemKey), now });
    } catch (error) {
      problem = `Record indexing will retry: ${errorKind(error)}`;
      report.failed += 1;
      await retryLater(task, problem, now);
    }
  }
  return problem;
}
