import type { searchPdfs } from "@schema";

import type { BucketStore } from "../drive/bucket-store";
import { sectionKey } from "./section-key";

/** Deletes every text part that was written for a PDF. */
export async function removeParts(
  store: BucketStore,
  bucket: string,
  manifest: typeof searchPdfs.$inferSelect,
): Promise<void> {
  for (const range of manifest.ranges) {
    await store.remove(bucket, sectionKey(manifest.nodeId, range));
  }
}
