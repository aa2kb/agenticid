import { expect, it as base, vi } from "vitest";

import { addRow } from "@/server/databases/add-row";
import { createDatabase } from "@/server/databases/create-database";
import { createTable } from "@/server/databases/create-table";
import { listRows } from "@/server/databases/list-rows";
import type { TableTarget } from "@/server/databases/targets";

import { customerD1 } from "../../tests/support/customer-database";
import { seedDatabaseTeam } from "../../tests/support/database-team";
import type { DatabaseTeam } from "../../tests/support/database-team";
import { memoryD1 } from "../../tests/support/memory-d1";
import { createOrders } from "../../tests/support/orders-table";
import { refusal } from "../../tests/support/refusal";
import { installDatabases } from "../../tests/support/stores";

vi.mock("void/db", async () => (await import("../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../tests/support/clerk")).voidEnvMock());

const it = base.extend("store", { auto: true }, () => {
  const store = memoryD1();
  installDatabases(store);
  return store;
});

const STAGES = [
  { key: "open", label: "Open" },
  { key: "won", label: "Won" },
];

type Deals = { deals: TableTarget; accountId: string };

/** A table of deals that point at the accounts of another table. */
async function createDeals({ ann }: DatabaseTeam): Promise<Deals> {
  const { id } = await createDatabase(ann, { name: "CRM" });
  await createTable(ann, id, {
    key: "accounts",
    fields: [{ name: "name", type: "short_text", required: true }],
  });
  await createTable(ann, id, {
    key: "deals",
    fields: [
      { name: "title", type: "short_text" },
      { name: "amount", type: "decimal", settings: { precision: 12, scale: 2 } },
      { name: "stage", type: "single_select", settings: { options: STAGES } },
      { name: "owner", type: "person" },
      { name: "account", type: "relation", settings: { table: "accounts" } },
    ],
  });
  const accounts = { databaseId: id, table: "accounts" };
  const account = await addRow(ann, accounts, { data: { name__text: "Acme" } });
  return { deals: { databaseId: id, table: "deals" }, accountId: account.id };
}

it("writes rows with full keys", async () => {
  const { ann } = await seedDatabaseTeam();
  const values = { customer__text: "Acme", units__integer: 12 };
  const row = await addRow(ann, await createOrders(ann), {
    data: { ...values, contact_email__email: "Orders@Example.com" },
  });
  expect(row.data).toMatchObject({ ...values, contact_email__email: "orders@example.com" });
});

it.for([
  [{ customer: "x" }, /customer__text/],
  [{ customer__text: "x", units__text: 3 }, /units__text/],
  [{ customer__text: "x", units__integer: "many" }, /units__integer/],
  [{ units__integer: 1 }, /customer__text: is required/],
] as const)("names the field that is wrong in %j", async ([data, message]) => {
  const { ann } = await seedDatabaseTeam();
  const refused = await refusal(addRow(ann, await createOrders(ann), { data }));
  expect(refused.message).toMatch(message);
});

it("stores decimals exactly, and single-select, person and relation values", async () => {
  const team = await seedDatabaseTeam();
  const { deals, accountId } = await createDeals(team);
  const values = {
    amount__decimal: "1234.50",
    stage__select: "open",
    owner__person: team.ann.agentId,
    account__relation: accountId,
  };
  const deal = await addRow(team.ann, deals, { data: { title__text: "Big", ...values } });
  expect(deal.data).toMatchObject(values);
  const page = await listRows(team.ann, deals, {
    sort: "-amount__decimal",
    filter: ["amount__decimal:gte:1000.00"],
  });
  expect(page.rows).toHaveLength(1);
  expect(page.labels.account__relation?.[accountId]).toBe("Acme");
});

it.for([
  ["amount__decimal", 12.5],
  ["stage__select", "lost"],
  ["account__relation", "missing"],
  ["owner__person", "ag_nobody"],
] as const)("refuses a wrong value in %s", async ([key, value]) => {
  const team = await seedDatabaseTeam();
  const { deals } = await createDeals(team);
  const refused = await refusal(addRow(team.ann, deals, { data: { [key]: value } }));
  expect(refused.message).toContain(key);
});

it("rolls a failed write back completely (no row, no activity)", async ({ store }) => {
  const { ann } = await seedDatabaseTeam();
  const orders = await createOrders(ann);
  store.failBatch.times = 1;
  await refusal(addRow(ann, orders, { data: { customer__text: "ghost" } }));
  const { rows } = await listRows(ann, orders, {});
  expect(rows).toHaveLength(0);
  const sqlite = store.sqlite(await customerD1(orders.databaseId));
  expect(sqlite.prepare("SELECT count(*) AS n FROM record_timeline").get()?.n).toBe(0);
  expect(sqlite.prepare("SELECT count(*) AS n FROM record_refs").get()?.n).toBe(0);
});
