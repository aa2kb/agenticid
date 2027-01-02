/** In-memory drive buckets for tests, with the calls a test wants to see. */
import type { BucketStore } from "@/server/drive/bucket-store";
import { StorageError } from "@/server/drive/storage-error";

export type MemoryBucket = BucketStore & {
  buckets: Map<string, Map<string, { bytes: Uint8Array; contentType: string }>>;
  /** Calls to createBucket, in order. */
  creates: string[];
  /** Fail the next createBucket calls with this error (a number: how many). */
  failCreate: { times: number; error: string };
};

/** A bucket store in memory. */
export function memoryBucket(): MemoryBucket {
  const buckets: MemoryBucket["buckets"] = new Map();
  const store: MemoryBucket = {
    buckets,
    creates: [],
    failCreate: { times: 0, error: "R2 refused the bucket (500)" },
    async createBucket(name) {
      store.creates.push(name);
      if (store.failCreate.times > 0) {
        store.failCreate.times -= 1;
        throw new StorageError(store.failCreate.error);
      }
      if (buckets.has(name)) return "exists";
      buckets.set(name, new Map());
      return "created";
    },
    async put(bucket, key, { body, contentType }) {
      const objects = buckets.get(bucket);
      if (!objects) throw new StorageError("R2 could not store the file (404)");
      objects.set(key, { bytes: Uint8Array.from(new Uint8Array(body)), contentType });
    },
    async get(bucket, key, range) {
      const object = buckets.get(bucket)?.get(key);
      if (!object) return null;
      const part = range ? object.bytes.subarray(range.start, range.end + 1) : object.bytes;
      const bytes = Uint8Array.from(part);
      return { body: bytes.buffer, size: object.bytes.byteLength, range };
    },
    async remove(bucket, key) {
      buckets.get(bucket)?.delete(key);
    },
  };
  return store;
}
