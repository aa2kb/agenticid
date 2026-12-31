import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { D1Error, D1_NAME_PREFIX, MAIN_D1_UUID, restStore } from "../../lib/databases/customer-d1";

const OURS = "0b5f5e0e-1d5e-4a7e-9d0a-2f6a9d7d6f11";
const OTHER = "9c1f6d7e-3a4b-4c8d-8e9f-0a1b2c3d4e5f";

function setup() {
  const calls: { url: string; method: string; body: string | null }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit = {}) => {
      calls.push({ url, method: init.method ?? "GET", body: (init.body as string | undefined) ?? null });
      return Response.json({ success: true, result: url.includes("/query") ? [{ results: [], success: true }] : { file_size: 4096 } });
    }),
  );
  const store = restStore("acct", "tok", async (uuid) => uuid === OURS);
  return { calls, store };
}

afterEach(() => vi.unstubAllGlobals());

describe("the D1 REST client guards", () => {
  it("queries and measures a database that is in the mapping table", async () => {
    const { store, calls } = setup();
    await expect(store.batch(OURS, [{ sql: "select 1" }])).resolves.toEqual([[]]);
    await expect(store.size(OURS)).resolves.toBe(4096);
    expect(calls).toHaveLength(2);
  });

  it("hard-refuses the main AgenticID database, even if it were mapped", async () => {
    vi.stubGlobal("fetch", vi.fn());
    const store = restStore("acct", "tok", async () => true);
    for (const uuid of [MAIN_D1_UUID, MAIN_D1_UUID.toUpperCase()]) {
      await expect(store.batch(uuid, [{ sql: "select 1" }])).rejects.toBeInstanceOf(D1Error);
      await expect(store.size(uuid)).rejects.toBeInstanceOf(D1Error);
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it("refuses a UUID that is not in the mapping table, without calling Cloudflare", async () => {
    const { store, calls } = setup();
    await expect(store.batch(OTHER, [{ sql: "drop table x" }])).rejects.toThrow(/not a database created by this feature/);
    await expect(store.size(OTHER)).rejects.toThrow(/not a database created by this feature/);
    expect(calls).toHaveLength(0);
  });

  it("binds only PostgreSQL and keeps the old D1 ID out of customer requests", () => {
    const config = readFileSync(new URL("../../void.config.ts", import.meta.url), "utf8");
    expect(config).toContain('database: "pg"');
    expect(config).not.toContain("d1_databases");
    expect(config).not.toContain(MAIN_D1_UUID);
  });

  it("creates only databases with the fixed name prefix", async () => {
    const { store, calls } = setup();
    await expect(store.create("somebody-elses-db")).rejects.toThrow(new RegExp(D1_NAME_PREFIX));
    expect(calls).toHaveLength(0);
  });
});

vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());
