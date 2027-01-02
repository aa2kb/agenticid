import { z } from "zod";

import { databaseOutput as output } from "../../../../../support/database-output";
import type { RowData } from "../databases-surface";
import type { Stage } from "./stage";

/** The orders later steps work with: one that stays and one that is archived. */
export type OrderRows = { first: string; archived: string };

const STOCK: readonly [
  units: number,
  status: string,
  total: string,
  note: string,
  shipped: boolean,
][] = [
  [5, "new", "10.50", "first note", false],
  [12, "shipped", "99.00", "bulk acme order", true],
  [8, "new", "20.25", "", false],
  [20, "shipped", "5.00", "bulk globex order", true],
  [1, "new", "0.99", "tiny", false],
];

const REFUSED_ROWS: readonly [step: string, data: RowData, code: string][] = [
  ["denied: bare key in a row", { units: 3 }, "invalid_field_key"],
  ["denied: wrong suffix", { units__text: "3" }, "invalid_field_key"],
  ["denied: wrong value", { units__integer: "many" }, "invalid_value"],
  ["denied: missing required value", { note__text: "no units" }, "invalid_value"],
  ["denied: unknown option", { units__integer: 2, status__select: "lost" }, "invalid_value"],
  [
    "denied: relation to a missing row",
    { units__integer: 2, customer__relation: "rec_missing" },
    "invalid_value",
  ],
];

/** Adds the customers and returns the one the orders belong to. */
async function addCustomers({ surface, world, run, customers }: Stage): Promise<string> {
  const acme = { name__text: "Acme", email__email: "buyer@acme.test" };
  const added = await run("add customer", surface.addRow(world.ann, customers, acme));
  await run("add second customer", surface.addRow(world.ann, customers, { name__text: "Globex" }));
  return output.row(added).id;
}

/** Adding rows, and every kind of value that is refused. */
export async function rowSteps(stage: Stage): Promise<OrderRows> {
  const { surface, world, run, orders } = stage;
  const customer = await addCustomers(stage);
  const ids: string[] = [];
  for (const [units, status, total, note, shipped] of STOCK) {
    const data = {
      units__integer: units,
      status__select: status,
      total__decimal: total,
      note__text: note,
      shipped__checkbox: shipped,
      customer__relation: customer,
      contact_email__email: "buyer@acme.test",
    };
    const added = await run(`add order ${units}`, surface.addRow(world.ann, orders, data));
    ids.push(output.row(added).id);
  }
  for (const [step, data, code] of REFUSED_ROWS) {
    await run(step, surface.addRow(world.ann, orders, data), code);
  }
  const text = z.string();
  return { first: text.parse(ids[0]), archived: text.parse(ids[4]) };
}
