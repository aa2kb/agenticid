import { searchItems, searchOutbox } from "@schema";

import { db } from "@/server/database";

import { atomic } from "../transaction";
import type { IndexRow } from "./index-row";
import { recordRows } from "./record-rows";
import { RECORDS_PAGE } from "./seed-records";
import type { RecordItem, RecordItems } from "./types";

/** The record an item of the index was made from. */
function recordKey(item: RecordItem): string {
  const key = /^((?:task|agent|database|event|list|message)__[a-zA-Z0-9_.-]+)\.md$/.exec(
    item.key,
  )?.[1];
  if (key === undefined) throw new Error("Unexpected record key");
  return key;
}

async function queueAgain(row: IndexRow, item: RecordItem, now: number): Promise<void> {
  const key = recordKey(item);
  const [known] = await db.select().from(searchItems).where(recordRows.item(row, key));
  if (known?.itemId === item.id && item.status === "completed") return;
  await atomic([
    db
      .insert(searchItems)
      .values({ indexId: row.id, itemKey: key, itemId: item.id, hash: "", sentAt: now })
      .onConflictDoNothing(),
    db
      .insert(searchOutbox)
      .values({ workspaceId: row.workspaceId, itemKey: key, source: "records", createdAt: now })
      .onConflictDoNothing(),
  ]);
}

/**
 * Recovers uploads whose acknowledgement was lost, including an intervening delete: compares one page of the index with the
 * receipts and queues what differs. Returns the page to continue after, or 0 when it was the last one.
 */
export async function reconcileRecords(
  row: IndexRow,
  items: RecordItems,
  now: number,
): Promise<number> {
  const page = row.verifyPage + 1;
  const { result } = await items.list({ page, per_page: RECORDS_PAGE, source: "builtin" });
  for (const item of result) await queueAgain(row, item, now);
  return result.length < RECORDS_PAGE ? 0 : page;
}
