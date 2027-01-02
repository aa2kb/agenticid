import { expect } from "vitest";

import { databaseOutput as output } from "../../../../../support/database-output";
import { CUSTOMER_FIELDS } from "../customer-fields";
import type { FieldIn } from "../databases-surface";
import { latest } from "./latest";
import type { Stage } from "./stage";

const ORDER_FIELDS: readonly FieldIn[] = [
  { name: "customer", type: "relation", settings: { table: "customers" } },
  { name: "units", type: "integer", required: true },
  {
    name: "status",
    type: "single_select",
    settings: {
      options: [
        { key: "new", label: "New" },
        { key: "shipped", label: "Shipped" },
      ],
    },
    default: "new",
  },
  { name: "total", type: "decimal", settings: { precision: 10, scale: 2 } },
  { name: "shipped", type: "checkbox" },
  { name: "note", type: "short_text" },
];

async function createTables({ surface, world: { ann }, id, run, orders }: Stage): Promise<void> {
  await run(
    "denied: table key with __",
    surface.createTable(ann, id, { key: "orders__text" }),
    "invalid_table",
  );
  await run(
    "denied: table key in capitals",
    surface.createTable(ann, id, { key: "Orders" }),
    "invalid_table",
  );
  const suffixed = [{ name: "email__email", type: "email" }];
  await run(
    "denied: field with __ in a new table",
    surface.createTable(ann, id, { key: "x", fields: suffixed }),
    "invalid_field",
  );
  const customers = { key: "customers", label: "Customers", fields: CUSTOMER_FIELDS };
  await run("create table customers", surface.createTable(ann, id, customers));
  await run(
    "create table orders",
    surface.createTable(ann, id, { key: "orders", fields: ORDER_FIELDS }),
  );
  await run(
    "denied: duplicate table",
    surface.createTable(ann, id, { key: "orders" }),
    "name_taken",
  );
  await run("tables", surface.tables(ann, id));
  await run("table", surface.table(ann, orders));
  await run("denied: unknown table", surface.table(ann, [id, "nope"]), "not_found");
}

async function relabelTable(stage: Stage): Promise<void> {
  const { surface, world, run, orders } = stage;
  const updatedAt = await latest.table(stage);
  await run(
    "rename table label",
    surface.updateTable(world.ann, orders, { label: "Customer orders", updatedAt }),
  );
  await run(
    "denied: rename a table label from a stale updatedAt",
    surface.updateTable(world.ann, orders, { label: "Stale label", updatedAt }),
    "version_conflict",
  );
  const kept = output.table(await run("the first label remains", surface.table(world.ann, orders)));
  expect(kept.label).toBe("Customer orders");
  expect(kept.updatedAt).toBeGreaterThan(updatedAt);
}

/** Creating, listing and renaming tables, and the navigation and overview that show them. */
export async function tableSteps(stage: Stage): Promise<void> {
  const { surface, world, id, run } = stage;
  await createTables(stage);
  await relabelTable(stage);
  const page = { databaseId: id };
  await run("navigate", surface.navigation(world.ann, page));
  await run("denied: retry hidden database", surface.navigation(world.cy, page), "not_found");
  await run("overview", surface.overview(world.ann, id));
}
