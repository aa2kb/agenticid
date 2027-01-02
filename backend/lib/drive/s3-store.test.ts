import { afterEach, expect, it, vi } from "vitest";

import type { BucketStore } from "./bucket-store";
import { s3Store } from "./s3-store";

const FILE = { body: new ArrayBuffer(1), contentType: "text/plain" };
const store = (): BucketStore => s3Store("acct", "key-id", "secret");
const answer = (body: string | null, init: ResponseInit): void => {
  vi.stubGlobal("fetch", () => Promise.resolve(new Response(body, init)));
};

afterEach(() => vi.unstubAllGlobals());

it("names the status and the reason when R2 refuses a bucket", async () => {
  answer("<Error><Code>BucketAlreadyExists</Code></Error>", { status: 409 });
  await expect(store().createBucket("b")).rejects.toMatchObject({
    name: "StorageError",
    message: "R2 refused the bucket (409 BucketAlreadyExists)",
    code: 409,
  });
  answer("nope", { status: 403 });
  await expect(store().createBucket("b")).rejects.toThrow("R2 refused the bucket (403)");
});

it("throws when R2 refuses a file", async () => {
  answer("", { status: 403 });
  await expect(store().put("b", "k", FILE)).rejects.toThrow("R2 could not store the file (403)");
  await expect(store().get("b", "k", null)).rejects.toThrow("R2 could not read the file (403)");
  await expect(store().remove("b", "k")).rejects.toThrow("R2 could not remove the file (403)");
});

it("takes a file that is not there as absent, or as removed already", async () => {
  answer("", { status: 404 });
  expect(await store().get("b", "k", null)).toBeNull();
  await expect(store().remove("b", "k")).resolves.toBeUndefined();
});

it("keeps the full size of a file that was read in part", async () => {
  answer("ell", { status: 206, headers: { "content-range": "bytes 1-3/5" } });
  const range = { start: 1, end: 3 };
  expect(await store().get("b", "k", range)).toMatchObject({ size: 5, range });
  answer("hello", { status: 200, headers: { "content-length": "5" } });
  expect(await store().get("b", "k", range)).toMatchObject({ size: 5, range: null });
});
