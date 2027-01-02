import { searchPdfs } from "@schema";
import { and, eq } from "void/db";
import type { SQL } from "void/db";

import { db } from "@/server/database";

import type { BucketStore, NewObject } from "../drive/bucket-store";
import { logFailure } from "../log-failure";
import { claimPdf } from "./claim-pdf";
import { connectedFor } from "./connected-for";
import { nextPdf } from "./next-pdf";
import type { WaitingPdf } from "./next-pdf";
import { removeParts } from "./remove-parts";
import { sectionKey } from "./section-key";
import type { PdfRange } from "./section-key";
import { splitPdf } from "./split-pdf";

const asText = (body: ArrayBuffer): NewObject => ({ body, contentType: "text/plain" });

async function pdfBytes(store: BucketStore, { file, bucket }: WaitingPdf): Promise<ArrayBuffer> {
  const object = await store.get(bucket, file.objectKey, null);
  if (object?.size !== file.sizeBytes) throw new Error("PDF unavailable");
  return object.body instanceof ArrayBuffer ? object.body : new Response(object.body).arrayBuffer();
}

/** Writes the text of the PDF in parts. `mine` holds while this attempt still has the file. */
async function publish(
  store: BucketStore,
  waiting: WaitingPdf,
  mine: SQL | undefined,
): Promise<void> {
  const { file, prior, bucket } = waiting;
  const ranges: PdfRange[] = [];
  if (prior) await removeParts(store, bucket, prior);
  await splitPdf(await pdfBytes(store, waiting), async (range, part) => {
    ranges.push(range);
    // Record each key before writing so interrupted writes and retries can be collected.
    const held = await db.update(searchPdfs).set({ ranges }).where(mine).returning();
    if (held.length === 0) throw new Error("Lost PDF lease");
    await store.put(bucket, sectionKey(file.id, range), asText(part));
  });
  await db.update(searchPdfs).set({ status: "ready", ranges }).where(mine);
}

/**
 * Prepares one waiting PDF of these drives, and says whether there was one. Even a hard runtime stop consumes an attempt and
 * cannot block other files forever.
 */
export async function preparePdf(
  store: BucketStore,
  driveIds: string[],
  now: Date,
): Promise<boolean> {
  const waiting = await nextPdf(driveIds, now);
  if (!waiting) return false;
  const { file } = waiting;
  if (!connectedFor(file.workspaceId) || file.objectKey !== `nodes/${file.id}`) return false;
  const attempt = await claimPdf(waiting, now);
  if (attempt === null) return true;
  const mine = and(eq(searchPdfs.nodeId, file.id), eq(searchPdfs.attempts, attempt));
  try {
    await publish(store, waiting, mine);
  } catch (error) {
    await db.update(searchPdfs).set({ status: "failed" }).where(mine);
    logFailure(`Search PDF preparation failed (${file.id})`, "error")(error);
  }
  return true;
}
