import { beforeEach, expect, it, vi } from "vitest";

import type { Who } from "@/server/databases/access";
import { addRow } from "@/server/databases/add-row";
import { archiveRow } from "@/server/databases/archive-row";
import { getRow } from "@/server/databases/get-row";
import { listRows } from "@/server/databases/list-rows";
import type { RowTarget, TableTarget } from "@/server/databases/targets";
import { updateRow } from "@/server/databases/update-row";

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

type Seeded = { ann: Who; orders: TableTarget; order: RowTarget; version: number };

async function seedOrder(): Promise<Seeded> {
  const { ann } = await seedDatabaseTeam();
  const orders = await createOrders(ann);
  const row = await addRow(ann, orders, { data: { customer__text: "Acme", units__integer: 1 } });
  return { ann, orders, order: { ...orders, row: row.id }, version: row.version };
}

it("edits a row, raises its version and archives it", async () => {
  const { ann, orders, order, version } = await seedOrder();
  const updated = await updateRow(ann, order, { data: { units__integer: 20 }, version });
  expect(updated.version).toBe(version + 1);
  const stored = await getRow(ann, order);
  expect(stored.data.units__integer).toBe(20);
  await archiveRow(ann, order);
  const active = await listRows(ann, orders, {});
  expect(active.rows).toHaveLength(0);
  const archived = await listRows(ann, orders, { archived: true });
  expect(archived.rows).toHaveLength(1);
});

it("refuses an edit without a version and writes nothing", async () => {
  const { ann, order } = await seedOrder();
  const refused = await refusal(updateRow(ann, order, { data: { units__integer: 2 } }));
  expect(refused).toMatchObject({ status: 428, code: "version_required" });
  const stored = await getRow(ann, order);
  expect(stored.data.units__integer).toBe(1);
});

it("never lets an edit replace a newer one", async () => {
  const { ann, order, version } = await seedOrder();
  const first = await updateRow(ann, order, { data: { units__integer: 10 }, version });
  const refused = await refusal(updateRow(ann, order, { data: { units__integer: 20 }, version }));
  expect(refused).toMatchObject({ status: 409, code: "version_conflict" });
  const stored = await getRow(ann, order);
  expect(stored.data.units__integer).toBe(10);
  expect(stored.version).toBe(first.version);
});

it("lets only one of two edits made from the same version win", async () => {
  const { ann, order, version } = await seedOrder();
  const results = await Promise.allSettled([
    updateRow(ann, order, { data: { units__integer: 10 }, version }),
    updateRow(ann, order, { data: { units__integer: 20 }, version }),
  ]);
  const won = results.filter((result) => result.status === "fulfilled");
  const lost = results.filter((result) => result.status === "rejected");
  expect(won).toHaveLength(1);
  expect(lost).toHaveLength(1);
  expect(lost[0]?.reason).toMatchObject({ status: 409, code: "version_conflict" });
  const stored = await getRow(ann, order);
  expect(stored.data.units__integer).toBe(won[0]?.value.data.units__integer);
  expect(stored.version).toBe(version + 1);
});
