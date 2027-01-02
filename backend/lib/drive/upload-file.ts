import { ApiProblemError } from "../api/problem";
import { newId } from "../ids";
import { logFailure } from "../log-failure";
import { ensureDriveIndex } from "../search/ensure-drive-index";
import type { Who } from "./access";
import type { BucketStore } from "./bucket-store";
import { checkFileSize } from "./check-file-size";
import { configuredStore } from "./configured-store";
import { contentTypeFor } from "./content-type-for";
import { describeNode } from "./describe-node";
import { insertNode } from "./insert-node";
import type { NodeInfo, NodeRow } from "./node-info";
import { openForWriting } from "./open-for-writing";
import { provision } from "./provision";

type Upload = { parentId?: string | undefined; name: string; bytes: ArrayBuffer };
type StoredFile = {
  store: BucketStore;
  bucket: string;
  node: Parameters<typeof insertNode>[1];
};

async function storeBytes({ bucket, node, store }: StoredFile, body: ArrayBuffer): Promise<void> {
  const { contentType, objectKey } = node;
  try {
    await store.put(bucket, objectKey, { body, contentType });
  } catch (error) {
    logFailure("Drive upload failed", "error")(error);
    throw new ApiProblemError(503, "drive_not_ready", "The file could not be stored. Try again");
  }
}

/** Writes the row of a stored file; if that fails the bytes are removed again. */
async function saveRow(who: Who, { bucket, node, store }: StoredFile): Promise<NodeRow> {
  try {
    return await insertNode(who, node);
  } catch (error) {
    await store
      .remove(bucket, node.objectKey)
      .catch(logFailure("Could not remove an unreferenced drive object", "error"));
    throw error;
  }
}

/** Stores a file: the bytes first, then the row; if the row cannot be written the bytes are removed again. */
export async function uploadFile(
  who: Who,
  driveId: string,
  { bytes, name, parentId = "" }: Upload,
): Promise<NodeInfo> {
  checkFileSize(bytes.byteLength);
  const { bucket, place } = await openForWriting(who, { driveId, parentId }, name);
  await provision(bucket);
  const id = newId("nd");
  const node = {
    ...place,
    id,
    kind: "file" as const,
    contentType: contentTypeFor(place.name),
    sizeBytes: bytes.byteLength,
    objectKey: `nodes/${id}`,
  };
  const file = { store: configuredStore(), bucket: bucket.physicalName, node };
  await storeBytes(file, bytes);
  const row = await saveRow(who, file);
  // The drive's search index is made when its first file arrives and reused afterwards. Search must never break an upload.
  const noIndex = logFailure("Search index for a drive was not prepared", "error");
  await ensureDriveIndex(who.workspaceId, driveId).catch(noIndex);
  return describeNode(row);
}
