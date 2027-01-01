import { searchIndexes, searchItems, searchOutbox } from "@schema";
import { and, eq } from "void/db";
import type { SQL } from "void/db";

import { RECORDS } from "./index-row";
import type { IndexRow } from "./index-row";

/** One queued change of a record. */
export type RecordTask = typeof searchOutbox.$inferSelect;

/** The conditions that pick the rows of the record queue. */
export const recordRows = {
  /** The change itself, unless the record changed again since it was read. */
  task: (task: RecordTask): SQL | undefined =>
    and(
      eq(searchOutbox.workspaceId, task.workspaceId),
      eq(searchOutbox.source, "records"),
      eq(searchOutbox.itemKey, task.itemKey),
      eq(searchOutbox.seq, task.seq),
    ),
  /** The index, as long as it still has the same instance and definition. */
  index: (row: IndexRow): SQL | undefined =>
    and(
      eq(searchIndexes.id, row.id),
      eq(searchIndexes.workspaceId, row.workspaceId),
      eq(searchIndexes.instance, row.instance),
      eq(searchIndexes.signature, RECORDS),
    ),
  /** The receipt of one record that was sent to the index. */
  item: (row: IndexRow, key: string): SQL | undefined =>
    and(eq(searchItems.indexId, row.id), eq(searchItems.itemKey, key)),
  /** Every change that waits in the workspace. */
  queue: (row: IndexRow): SQL | undefined =>
    and(eq(searchOutbox.workspaceId, row.workspaceId), eq(searchOutbox.source, "records")),
} as const;
