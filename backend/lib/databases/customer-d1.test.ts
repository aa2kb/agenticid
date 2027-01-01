import { afterEach, expect, it, vi } from "vitest";

import { restStore } from "@/server/databases/customer-d1";
import { D1Error } from "@/server/databases/d1-error";
import { D1_NAME_PREFIX, physicalD1Name } from "@/server/databases/physical-name";

vi.mock("void/env", async () => (await import("../../tests/support/clerk")).voidEnvMock());

const OURS = "0b5f5e0e-1d5e-4a7e-9d0a-2f6a9d7d6f11";
const OTHER = "9c1f6d7e-3a4b-4c8d-8e9f-0a1b2c3d4e5f";
const ACCOUNT = { account: "acct", token: "tok" };
const SIZE = 4096;
const select = [{ sql: "select 1" }];

/** Cloudflare's answers: no rows to a query, the size to anything else. */
function answer(url: string): Promise<Response> {
  const result = url.includes("/query") ? [{ results: [], success: true }] : { file_size: SIZE };
  return Promise.resolve(Response.json({ success: true, result }));
}

const ownsOurs = (uuid: string): Promise<boolean> => Promise.resolve(uuid === OURS);

afterEach(() => {
  vi.unstubAllGlobals();
});

it("queries and measures a database that is in the mapping table", async () => {
  const send = vi.fn(answer);
  vi.stubGlobal("fetch", send);
  const store = restStore(ACCOUNT, ownsOurs);
  await expect(store.batch(OURS, select)).resolves.toEqual([[]]);
  await expect(store.size(OURS)).resolves.toBe(SIZE);
  expect(send).toHaveBeenCalledTimes(2);
});

it("refuses malformed IDs before consulting the mapping or sending a request", async () => {
  const send = vi.fn(answer);
  vi.stubGlobal("fetch", send);
  const owns = vi.fn(ownsOurs);
  const store = restStore(ACCOUNT, owns);
  for (const uuid of ["", "invalid", `${OURS}/query`, `../${OTHER}`]) {
    await expect(store.batch(uuid, select)).rejects.toBeInstanceOf(D1Error);
    await expect(store.size(uuid)).rejects.toBeInstanceOf(D1Error);
  }
  expect(owns).not.toHaveBeenCalled();
  expect(send).not.toHaveBeenCalled();
});

it("refuses a UUID that is not in the mapping table, without calling Cloudflare", async () => {
  const send = vi.fn(answer);
  vi.stubGlobal("fetch", send);
  const store = restStore(ACCOUNT, ownsOurs);
  const refused = /not a database created by this feature/;
  await expect(store.batch(OTHER, [{ sql: "drop table x" }])).rejects.toThrow(refused);
  await expect(store.size(OTHER)).rejects.toThrow(refused);
  expect(send).not.toHaveBeenCalled();
});

it("reuses the exact provisioned name on retry without creating another database", async () => {
  const name = physicalD1Name(OURS);
  const result = [
    { uuid: OTHER, name: `${name}x` },
    { uuid: OURS, name },
  ];
  const send = vi.fn(() => Promise.resolve(Response.json({ success: true, result })));
  vi.stubGlobal("fetch", send);
  const store = restStore(ACCOUNT, () => Promise.resolve(false));
  await expect(store.create(name)).resolves.toEqual({ uuid: OURS, existed: true });
  expect(send).toHaveBeenCalledTimes(1);
  await expect(store.size(OURS)).rejects.toBeInstanceOf(D1Error);
  expect(send).toHaveBeenCalledTimes(1);
});

it("creates only databases with the fixed name prefix and a valid suffix", async () => {
  const send = vi.fn(answer);
  vi.stubGlobal("fetch", send);
  const store = restStore(ACCOUNT, ownsOurs);
  for (const name of [`${D1_NAME_PREFIX}invalid`, "somebody-elses-db"]) {
    await expect(store.create(name)).rejects.toThrow(new RegExp(D1_NAME_PREFIX));
  }
  expect(send).not.toHaveBeenCalled();
});
