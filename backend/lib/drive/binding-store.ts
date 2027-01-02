import { storage } from "void/storage";

import type { BucketStore } from "./bucket-store";

const objectKey = (bucket: string, key: string): string => `drive/${bucket}/${key}`;

// There is no bucket to make: the prefix is enough.
const created: Promise<"created"> = Promise.resolve("created");

/** The app's own STORAGE bucket, which holds every drive under its own prefix. For local development. */
export const bindingStore = (): BucketStore => ({
  createBucket: async () => created,
  put: async (bucket, key, { body, contentType }) => {
    await storage.put(objectKey(bucket, key), body, { httpMetadata: { contentType } });
  },
  get: async (bucket, key, range) => {
    const object = await storage.get(objectKey(bucket, key));
    if (!object) return null;
    const bytes = await object.arrayBuffer();
    return {
      body: range ? bytes.slice(range.start, range.end + 1) : bytes,
      size: bytes.byteLength,
      range,
    };
  },
  remove: async (bucket, key) => {
    await storage.delete(objectKey(bucket, key));
  },
});
