import { AwsClient } from "aws4fetch";

import { logFailure } from "../log-failure";
import type { BucketStore, ObjectRange, StoredObject } from "./bucket-store";
import { StorageError } from "./storage-error";

const ANSWER_WITHIN_MS = 25_000;

const objectPath = (bucket: string, key: string): string =>
  [bucket, ...key.split("/").map((part) => encodeURIComponent(part))].join("/");

const storeFailure = (action: string, { status }: Response): StorageError =>
  new StorageError(`R2 could not ${action} the file (${status})`, status);

async function bucketOutcome(response: Response): Promise<"created" | "exists"> {
  if (response.ok) return "created";
  const text = (await response.text().catch(logFailure("No reason came with a refusal"))) ?? "";
  // The same account created it before: an earlier attempt got as far as R2 and then lost the answer.
  if (response.status === 409 && text.includes("BucketAlreadyOwnedByYou")) return "exists";
  const code = /<Code>([^<]+)<\/Code>/.exec(text)?.[1];
  const status = code ? `${response.status} ${code}` : String(response.status);
  throw new StorageError(`R2 refused the bucket (${status})`, response.status);
}

/** Bytes of the whole object, also when only a part of it came. */
function fullSize({ headers }: Response): number {
  const total = /\/(\d+)$/.exec(headers.get("content-range") ?? "")?.[1];
  return Number(total ?? headers.get("content-length") ?? 0);
}

async function presentObject(response: Response, range: ObjectRange): Promise<StoredObject | null> {
  if (response.status === 404) {
    await response.body?.cancel();
    return null;
  }
  if (!response.ok || !response.body) {
    throw storeFailure("read", response);
  }
  const isPart = response.status === 206;
  return { body: response.body, size: fullSize(response), range: isPart ? range : null };
}

/** The buckets of one Cloudflare account, through R2's S3 API. */
export function s3Store(
  account: string,
  accessKeyId: string,
  secretAccessKey: string,
): BucketStore {
  const client = new AwsClient({ accessKeyId, secretAccessKey, service: "s3", region: "auto" });
  const callR2 = async (path: string, init: RequestInit): Promise<Response> =>
    client.fetch(`https://${account}.r2.cloudflarestorage.com/${path}`, {
      ...init,
      signal: AbortSignal.timeout(ANSWER_WITHIN_MS),
    });
  return {
    createBucket: async (name) => bucketOutcome(await callR2(name, { method: "PUT" })),
    put: async (bucket, key, { body, contentType }) => {
      const headers = { "content-type": contentType, "x-amz-content-sha256": "UNSIGNED-PAYLOAD" };
      const response = await callR2(objectPath(bucket, key), { method: "PUT", body, headers });
      if (!response.ok) throw storeFailure("store", response);
    },
    get: async (bucket, key, range) => {
      const headers: HeadersInit = range ? { range: `bytes=${range.start}-${range.end}` } : {};
      return presentObject(
        await callR2(objectPath(bucket, key), { method: "GET", headers }),
        range,
      );
    },
    remove: async (bucket, key) => {
      const response = await callR2(objectPath(bucket, key), { method: "DELETE" });
      if (!response.ok && response.status !== 404) {
        throw storeFailure("remove", response);
      }
    },
  };
}
