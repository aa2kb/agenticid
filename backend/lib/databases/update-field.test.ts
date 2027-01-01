import { beforeEach, expect, it, vi } from "vitest";

import type { Who } from "@/server/databases/access";
import { addField } from "@/server/databases/add-field";
import { addRow } from "@/server/databases/add-row";
import { archiveField } from "@/server/databases/archive-field";
import { getTable } from "@/server/databases/get-table";
import { listRows } from "@/server/databases/list-rows";
import type { ApiField } from "@/server/databases/present-field";
import type { FieldTarget, TableTarget } from "@/server/databases/targets";
import { updateField } from "@/server/databases/update-field";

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
  readField: (key: string) => Promise<ApiField>;
  units: FieldTarget;
  updatedAt: number;
};

async function seedUnits(): Promise<Seeded> {
  const { ann } = await seedDatabaseTeam();
  const orders = await createOrders(ann);
  const readField = async (key: string): Promise<ApiField> => {
    const { fields } = await getTable(ann, orders.databaseId, "orders");
    const found = fields.find((field) => field.key === key);
    if (!found) throw new Error(`There is no field ${key}`);
    return found;
  };
  const { updatedAt } = await readField("units__integer");
  return { ann, orders, readField, units: { ...orders, field: "units__integer" }, updatedAt };
}

it("needs the time of the last change for a change, but not for a preview", async () => {
  const { ann, units, updatedAt } = await seedUnits();
  expect(updatedAt).toEqual(expect.any(Number));
  const preview = await updateField(ann, units, { label: "Count", preview: true });
  expect(preview.applied).toBe(false);
  const refused = await refusal(updateField(ann, units, { label: "Count" }));
  expect(refused).toMatchObject({ status: 428, code: "version_required" });
});

it("never lets a label replace a newer one", async () => {
  const { ann, readField, units, updatedAt } = await seedUnits();
  const changed = await updateField(ann, units, { label: "Count", updatedAt });
  expect(changed.field.label).toBe("Count");
  const refused = await refusal(updateField(ann, units, { label: "Stale", updatedAt }));
  expect(refused).toMatchObject({ status: 409, code: "version_conflict" });
  expect(await readField("units__integer")).toMatchObject({ label: "Count" });
});

it("lets only one of two labels set from the same version win", async () => {
  const { ann, units, updatedAt } = await seedUnits();
  const results = await Promise.allSettled([
    updateField(ann, units, { label: "One", updatedAt }),
    updateField(ann, units, { label: "Two", updatedAt }),
  ]);
  expect(results.map(({ status }) => status).toSorted()).toEqual(["fulfilled", "rejected"]);
});

it("previews a new type without changing the field", async () => {
  const { ann, readField, units, updatedAt } = await seedUnits();
  const preview = await updateField(ann, units, { type: "short_text", preview: true });
  expect(preview.applied).toBe(false);
  expect(preview.field.updatedAt).toBe(updatedAt);
  expect(await readField("units__integer")).toMatchObject({ updatedAt });
});

it("changes a type and a name and keeps the data", async () => {
  const { ann, orders, readField, units, updatedAt } = await seedUnits();
  await addRow(ann, orders, { data: { customer__text: "A", units__integer: 5 } });
  const done = await updateField(ann, units, { type: "short_text", updatedAt });
  expect(done.applied).toBe(true);
  expect(done.field.key).toBe("units__text");
  const { rows } = await listRows(ann, orders, {});
  expect(rows[0]?.data.units__text).toBe("5");
  const renamed = await updateField(
    ann,
    { ...orders, field: "units__text" },
    { name: "quantity", updatedAt: done.field.updatedAt },
  );
  expect(renamed.field.key).toBe("quantity__text");
  await archiveField(ann, { ...orders, field: "quantity__text" });
  expect(await readField("quantity__text")).toMatchObject({ archived: true });
});

it("empties decimals on request when their number of decimal places changes", async () => {
  const { ann, orders } = await seedUnits();
  const settings = { scale: 2 };
  const { updatedAt } = await addField(ann, orders, { name: "price", type: "decimal", settings });
  const data = { customer__text: "A", price__decimal: "12.50" };
  await addRow(ann, orders, { data });
  const price = { ...orders, field: "price__decimal" };
  const change = { settings: { scale: 3 }, updatedAt };
  const refused = await refusal(updateField(ann, price, change));
  expect(refused).toMatchObject({ status: 409, code: "incompatible_values" });
  const { rows: kept } = await listRows(ann, orders, {});
  expect(kept[0]?.data.price__decimal).toBe("12.50");
  await updateField(ann, price, { ...change, clearInvalid: true });
  const { rows: emptied } = await listRows(ann, orders, {});
  expect(emptied[0]?.data.price__decimal).toBeNull();
});

it("changes a new field with the time its creation answered", async () => {
  const { ann, orders } = await seedUnits();
  const { key, updatedAt } = await addField(ann, orders, { name: "note", type: "short_text" });
  const note = { ...orders, field: key };
  const { field } = await updateField(ann, note, { label: "Remark", updatedAt });
  expect(field.label).toBe("Remark");
});
