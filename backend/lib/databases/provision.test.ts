import { expect, it as base, vi } from "vitest";

import { createDatabase } from "@/server/databases/create-database";
import { createTable } from "@/server/databases/create-table";
import { databaseUsage } from "@/server/databases/database-usage";
import { listDatabases } from "@/server/databases/list-databases";
import { retryProvision } from "@/server/databases/retry-provision";

import { customerD1 } from "../../tests/support/customer-database";
import { seedDatabaseTeam } from "../../tests/support/database-team";
import { memoryD1 } from "../../tests/support/memory-d1";
import { refusal } from "../../tests/support/refusal";
import { installDatabases } from "../../tests/support/stores";

vi.mock("void/db", async () => (await import("../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../tests/support/clerk")).voidEnvMock());

const CATALOG = ["_ag_meta", "_ag_tables", "_ag_fields", "record_refs", "record_timeline"];

const it = base.extend("store", { auto: true }, () => {
  const store = memoryD1();
  installDatabases(store);
  return store;
});

it("creates one D1 per database, with the prefix and the catalog", async ({ store }) => {
  const { ann } = await seedDatabaseTeam();
  const orders = await createDatabase(ann, { name: "Orders" });
  const more = await createDatabase(ann, { name: "Orders 2" });
  expect(orders.storage).toBe("ready");
  expect(more.id).not.toBe(orders.id);
  expect(store.creates).toHaveLength(2);
  expect(store.creates.every((name) => name.startsWith("agenticid-db-"))).toBe(true);
  const uuid = await customerD1(orders.id);
  expect(uuid).not.toBe(await customerD1(more.id));
  const tables = store
    .sqlite(uuid)
    .prepare("SELECT name FROM sqlite_master WHERE type='table'")
    .all();
  expect(tables.map((table) => table.name)).toEqual(expect.arrayContaining(CATALOG));
});

it("recovers after a failed provisioning without a duplicate D1", async ({ store }) => {
  const { ann } = await seedDatabaseTeam();
  store.failCreate.times = 2;
  const failed = await createDatabase(ann, { name: "Orders" });
  expect(failed.storage).not.toBe("ready");
  expect(await refusal(createTable(ann, failed.id, { key: "t" }))).toMatchObject({ status: 503 });
  const fixed = await retryProvision(ann, failed.id);
  expect(fixed.storage).toBe("ready");
  expect(store.databases.size).toBe(1);
  await retryProvision(ann, failed.id);
  expect(store.databases.size).toBe(1);
});

it("keeps display names unique per scope but not across scopes, and measures usage", async () => {
  const { ann, bob } = await seedDatabaseTeam();
  const { id } = await createDatabase(ann, { name: "Orders" });
  expect(await refusal(createDatabase(ann, { name: "orders" }))).toMatchObject({ status: 409 });
  await createDatabase(bob, { name: "Orders" });
  const listed = await listDatabases(ann);
  expect(listed[0]?.id).toBe(id);
  const usage = await databaseUsage(ann, id, { force: true });
  expect(usage.usedBytes).toBeGreaterThan(0);
  expect(usage.limitBytes).toBe(10 * 1024 ** 3);
});
