/**
 * Where the bytes of a drive live: one private R2 bucket per drive, reached through R2's S3 API with a dedicated
 * R2-only token (a Worker binding cannot open buckets that did not exist when it was deployed). The bucket NAME always
 * comes from drive_buckets, never from a request.
 *
 * Three implementations: S3 (production), the app's own STORAGE bucket (local development, DRIVE_STORAGE_MODE=binding)
 * and memory for tests (backend/tests/support/memory-bucket.ts).
 */

/** The first and last byte to read, both included; null reads the whole object. */
export type ObjectRange = { start: number; end: number } | null;

/** An object, or the part of it that was asked for. */
export type StoredObject = {
  body: ReadableStream | ArrayBuffer;
  /** Bytes of the whole object. */
  size: number;
  /** Set when only a range was read. */
  range: ObjectRange;
};

/** What a store keeps under a key. */
export type NewObject = { readonly body: ArrayBuffer; readonly contentType: string };

/** The operations every store offers. Each one throws a `StorageError` when the store refuses. */
export type BucketStore = {
  /** Creates the bucket; says so when it already existed in this account (an earlier attempt). */
  createBucket: (name: string) => Promise<"created" | "exists">;
  put: (bucket: string, key: string, file: NewObject) => Promise<void>;
  get: (bucket: string, key: string, range: ObjectRange) => Promise<StoredObject | null>;
  remove: (bucket: string, key: string) => Promise<void>;
};
