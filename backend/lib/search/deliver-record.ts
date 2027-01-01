import { searchItems, searchOutbox } from "@schema";

import { db } from "@/server/database";

import type { LiveText } from "./current";
import type { IndexRow } from "./index-row";
import { recordRevision } from "./record-revision";
import { recordRows } from "./record-rows";
import type { RecordTask } from "./record-rows";
import type { RecordItems } from "./types";

/** How long the index gets before a change is looked at again. */
const WAIT_MS = 30_000;
/** A deletion that did not finish by then is asked for again. */
const REMOVAL_RETRY_MS = 600_000;

/** One change on its way to the index. `doc` is missing when the record is no longer searchable. */
type Delivery = {
  row: IndexRow;
  items: RecordItems;
  task: RecordTask;
  doc: LiveText | undefined;
  now: number;
};
type Receipt = typeof searchItems.$inferSelect;
/** `done`: the index holds the current text. `waiting`: look again later. `free`: the index holds nothing under this name. */
type Progress = "done" | "waiting" | "free";

const nameOf = (task: RecordTask): string => `${task.itemKey}.md`;
const isMissing = (error: unknown): boolean =>
  error instanceof Error && /not found|\b404\b/i.test(error.message);

async function removeOld({ row, items, task, now }: Delivery, receipt: Receipt): Promise<void> {
  if (receipt.hash === "removing" && now - receipt.sentAt <= REMOVAL_RETRY_MS) return;
  await items.delete(receipt.itemId);
  await db
    .update(searchItems)
    .set({ hash: "removing", sentAt: now })
    .where(recordRows.item(row, task.itemKey));
}

/**
 * A successful upload to an existing key may still serve the previous document, and deletion itself is asynchronous. So the
 * receipt stays until the old item is gone.
 */
async function checkOld(delivery: Delivery, receipt: Receipt, hash: string): Promise<Progress> {
  const { row, items, task, doc } = delivery;
  const info = await items.get(receipt.itemId).info();
  if (info.key !== nameOf(task)) throw new Error("Mismatched item");
  const isCurrent = doc && (receipt.hash === hash || receipt.hash === `pending:${hash}`);
  if (isCurrent && info.status === "completed") {
    await db.update(searchItems).set({ hash }).where(recordRows.item(row, task.itemKey));
    return "done";
  }
  if (isCurrent && ["queued", "running"].includes(info.status)) return "waiting";
  await removeOld(delivery, receipt);
  return "waiting";
}

async function progressOf(delivery: Delivery, hash: string): Promise<Progress> {
  const mine = recordRows.item(delivery.row, delivery.task.itemKey);
  const [receipt] = await db.select().from(searchItems).where(mine);
  if (!receipt) return "free";
  try {
    return await checkOld(delivery, receipt, hash);
  } catch (error) {
    if (!isMissing(error)) throw error;
    await db.delete(searchItems).where(mine);
    return "free";
  }
}

async function upload(delivery: Delivery, doc: LiveText, hash: string): Promise<void> {
  const { row, items, task, now } = delivery;
  const [kind = ""] = task.itemKey.split("__");
  const result = await items.upload(nameOf(task), `# ${doc.text.replace("\n", "\n\n")}`, {
    metadata: { kind, updated: String(doc.updated), revision: hash },
  });
  if (!result.id || result.key !== nameOf(task)) throw new Error("Invalid upload receipt");
  const receipt = { itemId: result.id, hash: `pending:${hash}`, sentAt: now };
  await db
    .insert(searchItems)
    .values({ indexId: row.id, itemKey: task.itemKey, ...receipt })
    .onConflictDoUpdate({ target: [searchItems.indexId, searchItems.itemKey], set: receipt });
}

/** Brings the index one step closer to what the record says now, and takes the change off the queue when it is there. */
export async function deliverRecord(delivery: Delivery): Promise<void> {
  const { row, task, doc, now } = delivery;
  const hash = doc ? await recordRevision(row.instance, task.itemKey, doc) : "";
  const progress = await progressOf(delivery, hash);
  if (progress === "done" || (progress === "free" && !doc)) {
    await db.delete(searchOutbox).where(recordRows.task(task));
    return;
  }
  if (progress === "free" && doc) await upload(delivery, doc, hash);
  await db
    .update(searchOutbox)
    .set({ nextAttemptAt: now + WAIT_MS })
    .where(recordRows.task(task));
}
