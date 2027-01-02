import { logger } from "void/log";

import type { BucketStore } from "../drive/bucket-store";
import { errorKind } from "../error-kind";

/** A Worker request may make at most 1,000 subrequests (R2 reads count), so a sync reads the text of at most this many files. */
const MAX_BODY_READS = 150;
const MAX_FILE_BYTES = 256 * 1024;
const MAX_KEPT = 2000;
const TEXTUAL = /^(text\/|application\/(json|xml|x-yaml|yaml|csv)|application\/.*\+(json|xml))/;

type DriveFile = {
  readonly objectKey: string | null;
  readonly contentType: string | null;
  readonly sizeBytes: number | null;
};
/** The text of one file: empty when it is not a text file of a size worth reading, or could not be read. */
type ReadFileText = (file: DriveFile) => Promise<string>;
/** Starts one sync of one drive, with its own limit on new reads. */
export type FileTextReader = (store: BucketStore, bucket: string) => ReadFileText;

const textKey = (file: DriveFile): string | null =>
  TEXTUAL.test(file.contentType ?? "") && (file.sizeBytes ?? 0) <= MAX_FILE_BYTES
    ? file.objectKey
    : null;

/** Null when the store did not answer, so the next sync tries again. */
async function readText(store: BucketStore, bucket: string, key: string): Promise<string | null> {
  try {
    const object = await store.get(bucket, key, null);
    return object ? await new Response(object.body).text() : null;
  } catch (error) {
    logger.warn("Search could not read a drive file", { error: errorKind(error) });
    return null;
  }
}

/** Reads drive files for one built-in matcher and keeps their text: an object key is written once, so a refresh reads only new files. */
export function createFileTextReader(): FileTextReader {
  const kept = new Map<string, string>();
  const keep = (id: string, text: string): void => {
    const [oldest] = kept.keys();
    if (kept.size >= MAX_KEPT && oldest !== undefined) kept.delete(oldest);
    kept.set(id, text);
  };
  return (store, bucket) => {
    let reads = 0;
    return async (file) => {
      const key = textKey(file);
      if (!key) return "";
      const id = `${bucket}/${key}`;
      const known = kept.get(id);
      if (known !== undefined || reads >= MAX_BODY_READS) return known ?? "";
      reads += 1;
      const text = await readText(store, bucket, key);
      if (text !== null) keep(id, text);
      return text ?? "";
    };
  };
}
