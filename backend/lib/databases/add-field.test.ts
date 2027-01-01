import { expect, it as base, vi } from "vitest";

import { addField } from "@/server/databases/add-field";
import { archiveField } from "@/server/databases/archive-field";
import { createDatabase } from "@/server/databases/create-database";
import { createTable } from "@/server/databases/create-table";
import { getTable } from "@/server/databases/get-table";
import { listTables } from "@/server/databases/list-tables";

import { customerD1 } from "../../tests/support/customer-database";
import { seedDatabaseTeam } from "../../tests/support/database-team";
import { memoryD1 } from "../../tests/support/memory-d1";
import { createOrders } from "../../tests/support/orders-table";
import { refusal } from "../../tests/support/refusal";
import { installDatabases } from "../../tests/support/stores";

vi.mock("void/db", async () => (await import("../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../tests/support/clerk")).voidEnvMock());

/** The fields a table can hold next to the system columns. */
const MOST_FIELDS = 93;

const it = base.extend("store", { auto: true }, () => {
  const store = memoryD1();
  installDatabases(store);
  return store;
});

it("creates tables with <name>__<type> columns", async ({ store }) => {
  const { ann } = await seedDatabaseTeam();
  const { databaseId } = await createOrders(ann);
  const columns = store
    .sqlite(await customerD1(databaseId))
    .prepare('PRAGMA table_info("orders")')
    .all();
  expect(columns.map((column) => column.name)).toEqual(
    expect.arrayContaining(["id", "customer__text", "units__integer", "contact_email__email"]),
  );
});

it("adds a field once and rejects names with a type", async () => {
  const { ann } = await seedDatabaseTeam();
  const orders = await createOrders(ann);
  const typed = await refusal(addField(ann, orders, { name: "bad__email", type: "email" }));
  expect(typed.message).toMatch(/__/);
  const field = await addField(ann, orders, { name: "notes", type: "long_text" });
  expect(field.key).toBe("notes__longtext");
  const again = await refusal(addField(ann, orders, { name: "notes", type: "short_text" }));
  expect(again.status).toBe(409);
  const { fields } = await getTable(ann, orders.databaseId, "orders");
  expect(fields.map(({ key }) => key)).toContain("notes__longtext");
  expect(await listTables(ann, orders.databaseId)).toHaveLength(1);
});

it("counts reserved and archived columns against the platform limit", async () => {
  const { ann } = await seedDatabaseTeam();
  const { id } = await createDatabase(ann, { name: "Wide" });
  const wide = { databaseId: id, table: "wide" };
  await createTable(ann, id, { key: "wide", fields: [{ name: "f0", type: "short_text" }] });
  for (let count = 1; count < MOST_FIELDS; count++) {
    await addField(ann, wide, { name: `f${count}`, type: "short_text" });
  }
  const full = await refusal(addField(ann, wide, { name: "one_more", type: "short_text" }));
  expect(full).toMatchObject({ status: 409, code: "column_limit" });
  await archiveField(ann, { ...wide, field: "f0__text" });
  const still = await refusal(addField(ann, wide, { name: "still_too_many", type: "short_text" }));
  expect(still.code).toBe("column_limit");
});
