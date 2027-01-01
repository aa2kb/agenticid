/**
 * Where the bytes of a drive live: one private R2 bucket per drive, reached through R2's S3 API with a dedicated
 * R2-only token (a Worker binding cannot open buckets that did not exist when it was deployed). The bucket NAME always
 * comes from drive_buckets, never from a request.
 *
 * Three implementations: S3 (production), the app's own STORAGE bucket (local development, DRIVE_STORAGE_MODE=binding)
 * and memory (tests).
 */
import { AwsClient } from "aws4fetch";
import { env } from "void/env";
import { storage } from "void/storage";

export type ObjectRange = { start: number; end: number } | null;

export type StoredObject = {
  body: ReadableStream | ArrayBuffer;
  /** Bytes of the whole object. */
  size: number;
  /** Set when only a range was read. */
  range: { start: number; end: number } | null;
};

export interface BucketStore {
  /** Creates the bucket; true when it already existed in this account (an earlier attempt). Throws on any other answer. */
  createBucket(name: string): Promise<"created" | "exists">;
  put(bucket: string, key: string, body: ArrayBuffer, contentType: string): Promise<void>;
  get(bucket: string, key: string, range: ObjectRange): Promise<StoredObject | null>;
  remove(bucket: string, key: string): Promise<void>;
}

export class StorageError extends Error {}

/** `bytes=a-b`, `bytes=a-` or `bytes=-n` against a known size; null when absent or not satisfiable as a single range. */
export function parseRange(
  header: string | null | undefined,
  size: number,
): ObjectRange | "invalid" | null {
  if (!header || !header.trim().startsWith("bytes=")) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match || (!match[1] && !match[2])) return "invalid";
  let start: number;
  let end: number;
  if (match[1]) {
    start = Number(match[1]);
    end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  } else {
    const tail = Number(match[2]);
    if (!tail) return "invalid";
    start = Math.max(size - tail, 0);
    end = size - 1;
  }
  if (start >= size || start > end) return "invalid";
  return { start, end };
}

// --- S3 API ---------------------------------------------------------------------------------------------------------

export function s3Store(
  account: string,
  accessKeyId: string,
  secretAccessKey: string,
): BucketStore {
  const client = new AwsClient({ accessKeyId, secretAccessKey, service: "s3", region: "auto" });
  const host = `https://${account}.r2.cloudflarestorage.com`;
  const url = (bucket: string, key = "") =>
    `${host}/${bucket}${key ? `/${key.split("/").map(encodeURIComponent).join("/")}` : ""}`;
  const send = (input: string, init: RequestInit) =>
    client.fetch(input, { ...init, signal: AbortSignal.timeout(25_000) });

  return {
    async createBucket(name) {
      const response = await send(url(name), { method: "PUT" });
      if (response.ok) return "created";
      const text = await response.text().catch(() => "");
      // The same account created it before: an earlier attempt got as far as R2 and then lost the answer.
      if (response.status === 409 && text.includes("BucketAlreadyOwnedByYou")) return "exists";
      throw new StorageError(
        `R2 refused the bucket (${response.status}${/<Code>([^<]+)<\/Code>/.exec(text)?.[1] ? ` ${/<Code>([^<]+)<\/Code>/.exec(text)?.[1]}` : ""})`,
      );
    },
    async put(bucket, key, body, contentType) {
      const response = await send(url(bucket, key), {
        method: "PUT",
        body,
        headers: { "content-type": contentType, "x-amz-content-sha256": "UNSIGNED-PAYLOAD" },
      });
      if (!response.ok) throw new StorageError(`R2 could not store the file (${response.status})`);
    },
    async get(bucket, key, range) {
      const response = await send(url(bucket, key), {
        method: "GET",
        headers: range ? { range: `bytes=${range.start}-${range.end}` } : {},
      });
      if (response.status === 404) {
        await response.body?.cancel();
        return null;
      }
      if (!response.ok || !response.body) {
        throw new StorageError(`R2 could not read the file (${response.status})`);
      }
      const total = /\/(\d+)$/.exec(response.headers.get("content-range") ?? "")?.[1];
      const size = total ? Number(total) : Number(response.headers.get("content-length") ?? 0);
      return { body: response.body, size, range: response.status === 206 && range ? range : null };
    },
    async remove(bucket, key) {
      const response = await send(url(bucket, key), { method: "DELETE" });
      if (!response.ok && response.status !== 404) {
        throw new StorageError(`R2 could not remove the file (${response.status})`);
      }
    },
  };
}

// --- The app's own bucket (local development) -------------------------------------------------------------------------

export function bindingStore(): BucketStore {
  const full = (bucket: string, key: string) => `drive/${bucket}/${key}`;
  return {
    async createBucket() {
      return "created";
    },
    async put(bucket, key, body, contentType) {
      await storage.put(full(bucket, key), body, { httpMetadata: { contentType } });
    },
    async get(bucket, key, range) {
      const object = await storage.get(full(bucket, key));
      if (!object) return null;
      const bytes = await object.arrayBuffer();
      return {
        body: range ? bytes.slice(range.start, range.end + 1) : bytes,
        size: bytes.byteLength,
        range,
      };
    },
    async remove(bucket, key) {
      await storage.delete(full(bucket, key));
    },
  };
}

// --- Memory (tests) ---------------------------------------------------------------------------------------------------

export type MemoryStore = BucketStore & {
  buckets: Map<string, Map<string, { bytes: Uint8Array; contentType: string }>>;
  /** Calls to createBucket, in order. */
  creates: string[];
  /** Fail the next createBucket calls with this error (a number: how many). */
  failCreate: { times: number; error: string };
};

export function memoryStore(): MemoryStore {
  const buckets: MemoryStore["buckets"] = new Map();
  const store: MemoryStore = {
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
    async put(bucket, key, body, contentType) {
      const objects = buckets.get(bucket);
      if (!objects) throw new StorageError("R2 could not store the file (404)");
      objects.set(key, { bytes: new Uint8Array(body.slice(0)), contentType });
    },
    async get(bucket, key, range) {
      const object = buckets.get(bucket)?.get(key);
      if (!object) return null;
      const bytes = range ? object.bytes.slice(range.start, range.end + 1) : object.bytes.slice();
      return { body: bytes.buffer, size: object.bytes.byteLength, range };
    },
    async remove(bucket, key) {
      buckets.get(bucket)?.delete(key);
    },
  };
  return store;
}

// --- Which one is in use ----------------------------------------------------------------------------------------------

let override: BucketStore | null = null;

/** Tests set the store; pass null to go back to the configured one. */
export const useStore = (store: BucketStore | null) => {
  override = store;
};

export function bucketStore(): BucketStore | null {
  if (override) return override;
  if (env.DRIVE_STORAGE_MODE === "binding") return bindingStore();
  if (env.R2_ACCOUNT_ID && env.R2_ACCESS_KEY_ID && env.R2_SECRET_ACCESS_KEY) {
    return s3Store(env.R2_ACCOUNT_ID, env.R2_ACCESS_KEY_ID, env.R2_SECRET_ACCESS_KEY);
  }
  return null;
}
