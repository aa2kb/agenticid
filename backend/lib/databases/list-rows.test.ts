import { beforeEach, expect, it, vi } from "vitest";

import type { Who } from "@/server/databases/access";
import { addRow } from "@/server/databases/add-row";
import { listRows } from "@/server/databases/list-rows";
import { overview } from "@/server/databases/overview";
import type { RowPage, RowQuery } from "@/server/databases/row-page";
import type { TableTarget } from "@/server/databases/targets";

import { seedDatabaseTeam } from "../../tests/support/database-team";
import { memoryD1 } from "../../tests/support/memory-d1";
import { createOrders } from "../../tests/support/orders-table";
import { refusal } from "../../tests/support/refusal";
import { installDatabases } from "../../tests/support/stores";

vi.mock("void/db", async () => (await import("../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../tests/support/clerk")).voidEnvMock());

const NAMES = ["Zoë", "تقرير", "東京", "🚀 Launch"];
const ORDERS = 25;

beforeEach(() => {
  installDatabases(memoryD1());
});

type Seeded = {
  ann: Who;
  orders: TableTarget;
  listOrders: (query: RowQuery) => Promise<RowPage>;
};

/** Orders numbered from 0; every fifth has no units. */
async function seedOrders(): Promise<Seeded> {
  const { ann } = await seedDatabaseTeam();
  const orders = await createOrders(ann);
  for (let index = 0; index < ORDERS; index++) {
    const customer = `Customer ${String(index).padStart(2, "0")}`;
    const units = index % 5 === 0 ? {} : { units__integer: index };
    await addRow(ann, orders, { data: { customer__text: customer, ...units } });
  }
  return { ann, orders, listOrders: (query) => listRows(ann, orders, query) };
}

it("pages through sorted rows, each once, and counts them on the first page", async () => {
  const { ann, orders, listOrders } = await seedOrders();
  const first = await listOrders({ limit: 10, sort: "units__integer" });
  expect(first.rows).toHaveLength(10);
  expect(first.total).toBe(ORDERS);
  expect(first.next).toEqual(expect.any(String));
  const seen = first.rows.map(({ id }) => id);
  let cursor = first.next;
  while (cursor !== null) {
    const page = await listOrders({ limit: 10, sort: "units__integer", cursor });
    expect(page.total).toBeNull();
    seen.push(...page.rows.map(({ id }) => id));
    cursor = page.next;
  }
  expect(seen).toHaveLength(ORDERS);
  expect(new Set(seen).size).toBe(ORDERS);
  const { totals } = await overview(ann, orders.databaseId);
  expect(totals).toEqual({ tables: 1, rows: ORDERS });
});

it("sorts, filters and searches on the server", async () => {
  const { listOrders } = await seedOrders();
  const many = await listOrders({ filter: ["units__integer:gte:20"] });
  expect(many.rows).toHaveLength(4);
  const empty = await listOrders({ filter: ["units__integer:empty"] });
  expect(empty.rows).toHaveLength(5);
  const found = await listOrders({ q: "customer 07" });
  expect(found.rows).toHaveLength(1);
  const last = await listOrders({ sort: "-customer__text", limit: 2 });
  expect(last.rows[0]?.data.customer__text).toBe("Customer 24");
  expect(await refusal(listOrders({ filter: ["bogus__text:eq:1"] }))).toMatchObject({
    status: 422,
  });
});

it("pages through rows sorted by names in any script", async () => {
  const { ann } = await seedDatabaseTeam();
  const orders = await createOrders(ann);
  for (const name of NAMES) await addRow(ann, orders, { data: { customer__text: name } });
  const seen: unknown[] = [];
  let cursor: string | undefined;
  do {
    const page = await listRows(ann, orders, { limit: 1, sort: "customer__text", cursor });
    seen.push(...page.rows.map((row) => row.data.customer__text));
    cursor = page.next ?? undefined;
  } while (cursor !== undefined);
  expect(seen).toEqual(NAMES.toSorted());
});
