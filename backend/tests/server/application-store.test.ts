import { vi, expect, it } from "vitest";
import { db, sql } from "void/db";

import { restStore } from "../../lib/databases/customer-d1";
import { pingDb } from "../../lib/health";
import { atomic } from "../../lib/transaction";

vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());

it("sends customer SQL only to D1 and application health only to Postgres", async () => {
  const query = vi.spyOn((db as typeof db & { $client: import("pg").Pool }).$client, "query");
  const send = vi.fn(async () =>
    Response.json({ success: true, result: [{ results: [{ value: 11 }], success: true }] }),
  );
  vi.stubGlobal("fetch", send);
  try {
    const uuid = "efe653ea-1979-4ba5-a722-1b026c940474";
    const customer = restStore({ account: "account", token: "token" }, async (id) => id === uuid);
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
  await expect(
    atomic([sql`insert into atomic_test values (1)`, sql`insert into atomic_test values (1)`]),
  ).rejects.toThrow();
  expect((await db.execute(sql`select * from atomic_test`)).rows).toEqual([]);
});

vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());
