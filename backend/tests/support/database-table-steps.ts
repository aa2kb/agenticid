import type { DatabaseOutcome as Outcome, DatabasesSurface, FieldIn } from "./databases-surfaces";
import type { World } from "./teams-world";

/** Shared shape for the navigation and parity customer tables. */
export const CUSTOMERS: FieldIn[] = [
  { name: "name", type: "short_text", required: true },
  { name: "email", type: "email" },
];
const ORDERS: FieldIn[] = [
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

/** Record one operation and check its optional expected error code. */
export type RecordStep = (
  step: string,
  pending: Promise<Outcome>,
  code?: string | null,
) => Promise<Outcome>;

/** Exercise table creation and listing through a single selected interface. */
export async function createTables(
  surface: DatabasesSurface,
  { world, id }: { world: World; id: string },
  run: RecordStep,
): Promise<void> {
  // ---- tables ----
  await run(
    "denied: table key with __",
    surface.createTable(world.ann, id, { key: "orders__text" }),
    "invalid_table",
  );
  await run(
    "denied: table key in capitals",
    surface.createTable(world.ann, id, { key: "Orders" }),
    "invalid_table",
  );
  await run(
    "denied: field with __ in a new table",
    surface.createTable(world.ann, id, {
      key: "x",
      fields: [{ name: "email__email", type: "email" }],
    }),
    "invalid_field",
  );
  await run(
    "create table customers",
    surface.createTable(world.ann, id, { key: "customers", label: "Customers", fields: CUSTOMERS }),
    null,
  );
  await run(
    "create table orders",
    surface.createTable(world.ann, id, { key: "orders", fields: ORDERS }),
    null,
  );
  await run(
    "denied: duplicate table",
    surface.createTable(world.ann, id, { key: "orders" }),
    "name_taken",
  );
  await run("tables", surface.tables(world.ann, id), null);
  await run("table", surface.table(world.ann, id, "orders"), null);
  await run("denied: unknown table", surface.table(world.ann, id, "nope"), "not_found");
}
