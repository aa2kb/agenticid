import { beforeEach, expect, it, vi } from "vitest";

import type { Who } from "@/server/databases/access";
import { createTable } from "@/server/databases/create-table";
import { getTable } from "@/server/databases/get-table";
import type { ApiTable } from "@/server/databases/present-table";
import type { TableTarget } from "@/server/databases/targets";
import { updateTable } from "@/server/databases/update-table";

import { seedDatabaseTeam } from "../../tests/support/database-team";
import { memoryD1 } from "../../tests/support/memory-d1";
import { createOrders } from "../../tests/support/orders-table";
import { refusal } from "../../tests/support/refusal";
import { installDatabases } from "../../tests/support/stores";

vi.mock("void/db", async () => (await import("../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../tests/support/clerk")).voidEnvMock());

beforeEach(() => {
  installDatabases(memoryD1());
});

type Seeded = {
  ann: Who;
  orders: TableTarget;
  readTable: () => Promise<ApiTable>;
  table: ApiTable;
};

async function seedTable(): Promise<Seeded> {
  const { ann } = await seedDatabaseTeam();
  const orders = await createOrders(ann);
  const readTable = (): Promise<ApiTable> => getTable(ann, orders.databaseId, "orders");
  return { ann, orders, readTable, table: await readTable() };
}

it("refuses a new label without the time of the last change", async () => {
  const { ann, orders, readTable, table } = await seedTable();
  expect(table.updatedAt).toEqual(expect.any(Number));
  const refused = await refusal(updateTable(ann, orders, { label: "Nope" }));
  expect(refused).toMatchObject({ status: 428, code: "version_required" });
  expect(await readTable()).toMatchObject({ label: table.label });
});

it("never lets a label replace a newer one", async () => {
  const { ann, orders, readTable, table } = await seedTable();
  const { updatedAt } = table;
  const renamed = await updateTable(ann, orders, { label: "Customer orders", updatedAt });
  expect(renamed.updatedAt).toBeGreaterThan(updatedAt);
  const refused = await refusal(updateTable(ann, orders, { label: "Stale", updatedAt }));
  expect(refused).toMatchObject({ status: 409, code: "version_conflict" });
  expect(await readTable()).toMatchObject({ label: "Customer orders" });
});

it("lets only one of two labels set from the same version win", async () => {
  const { ann, orders, table } = await seedTable();
  const { updatedAt } = table;
  const results = await Promise.allSettled([
    updateTable(ann, orders, { label: "One", updatedAt }),
    updateTable(ann, orders, { label: "Two", updatedAt }),
  ]);
  expect(results.map(({ status }) => status).toSorted()).toEqual(["fulfilled", "rejected"]);
});

it("answers a new table as it is stored, with the time of its creation", async () => {
  const { ann, orders } = await seedTable();
  const fields = [{ name: "title", type: "short_text" } as const];
  const created = await createTable(ann, orders.databaseId, { key: "notes", fields });
  expect(created).toEqual(await getTable(ann, orders.databaseId, "notes"));
});
