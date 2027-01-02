import { readFileSync } from "node:fs";

import type { Pool } from "pg";
import { expect, it, vi } from "vitest";
import { db, sql } from "void/db";

import { restStore } from "@/server/databases/customer-d1";
import { pingDb } from "@/server/ping-db";
import { atomic } from "@/server/transaction";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());

it("binds only PostgreSQL for application storage", () => {
  const config = readFileSync("void.config.ts", "utf8");
  expect(config).toContain('database: "pg"');
  expect(config).not.toContain("d1_databases");
});

it("sends customer SQL only to D1 and application health only to Postgres", async () => {
  const query = vi.spyOn((db as typeof db & { $client: Pool }).$client, "query");
  const result = [{ results: [{ value: 11 }], success: true }];
  const send = vi.fn(() => Promise.resolve(Response.json({ success: true, result })));
  vi.stubGlobal("fetch", send);
  try {
    const uuid = "efe653ea-1979-4ba5-a722-1b026c940474";
    const account = { account: "account", token: "token" };
    const customer = restStore(account, (id) => Promise.resolve(id === uuid));
    expect(await customer.batch(uuid, [{ sql: "SELECT 11 AS value" }])).toEqual([[{ value: 11 }]]);
    expect(send).toHaveBeenCalledWith(
      expect.stringContaining(`/d1/database/${uuid}/query`),
      expect.anything(),
    );
    expect(query).not.toHaveBeenCalled();
    expect(await pingDb()).toBe(true);
    expect(query).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledTimes(1);
  } finally {
    query.mockRestore();
    vi.unstubAllGlobals();
  }
});

it("rolls the entire transaction back when the last statement fails", async () => {
  await db.execute(sql`create table atomic_test (id int primary key)`);
  const insert = sql`insert into atomic_test values (1)`;
  await expect(atomic([insert, insert])).rejects.toThrow();
  const { rows } = await db.execute(sql`select * from atomic_test`);
  expect(rows).toEqual([]);
});
