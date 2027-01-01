import { readFileSync } from "node:fs";

import { afterEach, describe, expect, it, vi } from "vitest";

import { restStore } from "../../lib/databases/customer-d1";
import { isCustomerInstance } from "../../lib/databases/customer-instance";
import { D1Error } from "../../lib/databases/d1-error";
import { D1_NAME_PREFIX, physicalD1Name } from "../../lib/databases/physical-name";

const OURS = "0b5f5e0e-1d5e-4a7e-9d0a-2f6a9d7d6f11";
const OTHER = "9c1f6d7e-3a4b-4c8d-8e9f-0a1b2c3d4e5f";

function setup() {
  const calls: { url: string; method: string; body: string | null }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit = {}) => {
      calls.push({
        url,
        method: init.method ?? "GET",
        body: (init.body as string | undefined) ?? null,
      });
      return Response.json({
        success: true,
        result: url.includes("/query") ? [{ results: [], success: true }] : { file_size: 4096 },
      });
    }),
  );
  const store = restStore({ account: "acct", token: "tok" }, async (uuid) => uuid === OURS);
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

  it("requires the provisioned name for the same instance", () => {
    const mapping = { instanceUuid: OURS, physicalName: physicalD1Name(OURS) };
    expect(isCustomerInstance(mapping)).toBe(true);
    expect(isCustomerInstance({ ...mapping, physicalName: physicalD1Name(OTHER) })).toBe(false);
    expect(isCustomerInstance({ ...mapping, physicalName: "unrelated" })).toBe(false);
    expect(isCustomerInstance({ ...mapping, instanceUuid: "" })).toBe(false);
  });

  it("refuses malformed IDs before consulting the mapping or sending a request", async () => {
    vi.stubGlobal("fetch", vi.fn());
    const owns = vi.fn(async () => true);
    const store = restStore({ account: "acct", token: "tok" }, owns);
    for (const uuid of ["", "invalid", `${OURS}/query`, `../${OTHER}`]) {
      await expect(store.batch(uuid, [{ sql: "select 1" }])).rejects.toBeInstanceOf(D1Error);
      await expect(store.size(uuid)).rejects.toBeInstanceOf(D1Error);
    }
    expect(owns).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("refuses a UUID that is not in the mapping table, without calling Cloudflare", async () => {
    const { store, calls } = setup();
    await expect(store.batch(OTHER, [{ sql: "drop table x" }])).rejects.toThrow(
      /not a database created by this feature/,
    );
    await expect(store.size(OTHER)).rejects.toThrow(/not a database created by this feature/);
    expect(calls).toHaveLength(0);
  });

  it("binds only PostgreSQL for application storage", () => {
    const config = readFileSync(new URL("../../void.config.ts", import.meta.url), "utf8");
    expect(config).toContain('database: "pg"');
    expect(config).not.toContain("d1_databases");
  });

  it("reuses the exact provisioned name on retry without creating another database", async () => {
    const name = physicalD1Name(OURS);
    const send = vi.fn(async () =>
      Response.json({
        success: true,
        result: [
          { uuid: OTHER, name: `${name}x` },
          { uuid: OURS, name },
        ],
      }),
    );
    vi.stubGlobal("fetch", send);
    const store = restStore({ account: "acct", token: "tok" }, async () => false);
    await expect(store.create(name)).resolves.toEqual({ uuid: OURS, existed: true });
    expect(send).toHaveBeenCalledTimes(1);
    await expect(store.size(OURS)).rejects.toBeInstanceOf(D1Error);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("creates only databases with the fixed name prefix and a valid suffix", async () => {
    const { store, calls } = setup();
    await expect(store.create(`${D1_NAME_PREFIX}invalid`)).rejects.toThrow(
      new RegExp(D1_NAME_PREFIX),
    );
    await expect(store.create("somebody-elses-db")).rejects.toThrow(new RegExp(D1_NAME_PREFIX));
    expect(calls).toHaveLength(0);
  });
});

vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());
