/** The R2 client: signed S3 calls, bucket creation that converges, byte ranges. */
import { afterEach, describe, expect, it, vi } from "vitest";

import type { BucketStore } from "@/server/drive/bucket-store";
import { parseRange } from "@/server/drive/parse-range";
import { s3Store } from "@/server/drive/s3-store";
import { StorageError } from "@/server/drive/storage-error";

afterEach(() => vi.unstubAllGlobals());

type Call = { url: string; method: string; auth: string };

/** Answers every fetch with `respond` and keeps what was sent. */
function stubFetch(respond: (url: string, init: RequestInit) => Response): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal("fetch", async (input: Request | string | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init);
    calls.push({
      url: request.url,
      method: request.method,
      auth: request.headers.get("authorization") ?? "",
    });
    return respond(request.url, { method: request.method });
  });
  return calls;
}

describe("s3Store", () => {
  const store = (): BucketStore => s3Store("acct123", "key-id", "secret");

  it("creates a bucket with a signed PUT on the account endpoint", async () => {
    const calls = stubFetch(() => new Response(null, { status: 200 }));
    expect(
      await store().createBucket("abcdefghijklmnopqrstuvwxyz-abcdefghijklmnopqrstuvwxyz"),
    ).toBe("created");
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      method: "PUT",
      url: "https://acct123.r2.cloudflarestorage.com/abcdefghijklmnopqrstuvwxyz-abcdefghijklmnopqrstuvwxyz",
    });
    expect(calls[0]!.auth).toContain("AWS4-HMAC-SHA256");
    expect(calls[0]!.auth).toContain("key-id/");
    expect(calls[0]!.auth).not.toContain("secret");
  });

  it("treats a bucket we already own as created, and anything else as a failure", async () => {
    stubFetch(
      () => new Response("<Error><Code>BucketAlreadyOwnedByYou</Code></Error>", { status: 409 }),
    );
    expect(await store().createBucket("b")).toBe("exists");
    stubFetch(
      () => new Response("<Error><Code>BucketAlreadyExists</Code></Error>", { status: 409 }),
    );
    await expect(store().createBucket("b")).rejects.toBeInstanceOf(StorageError);
    stubFetch(() => new Response("nope", { status: 403 }));
    await expect(store().createBucket("b")).rejects.toBeInstanceOf(StorageError);
  });

  it("reads and writes objects by bucket and key", async () => {
    const calls = stubFetch((_url, init) =>
      init.method === "GET"
        ? new Response("hello", { status: 200, headers: { "content-length": "5" } })
        : new Response(null, { status: 200 }),
    );
    await store().put("bkt", "nodes/n1", {
      body: new TextEncoder().encode("hello").buffer,
      contentType: "application/octet-stream",
    });
    const got = await store().get("bkt", "nodes/n1", { start: 0, end: 4 });
    expect(await new Response(got!.body as BodyInit).text()).toBe("hello");
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      "PUT https://acct123.r2.cloudflarestorage.com/bkt/nodes/n1",
      "GET https://acct123.r2.cloudflarestorage.com/bkt/nodes/n1",
    ]);
  });
});

describe("parseRange", () => {
  it("handles open, closed and suffix ranges and rejects the rest", () => {
    expect(parseRange(null, 100)).toBeNull();
    expect(parseRange("bytes=0-9", 100)).toEqual({ start: 0, end: 9 });
    expect(parseRange("bytes=90-", 100)).toEqual({ start: 90, end: 99 });
    expect(parseRange("bytes=-10", 100)).toEqual({ start: 90, end: 99 });
    expect(parseRange("bytes=0-999", 100)).toEqual({ start: 0, end: 99 });
    expect(parseRange("bytes=200-300", 100)).toBe("invalid");
    expect(parseRange("bytes=5-2", 100)).toBe("invalid");
    expect(parseRange("items=0-1", 100)).toBeNull();
  });
});
