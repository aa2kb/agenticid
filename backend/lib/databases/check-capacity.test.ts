import { databaseInstances } from "@schema";
import { expect, it, vi } from "vitest";
import { db, eq } from "void/db";

import { addRow } from "@/server/databases/add-row";
import { databaseUsage } from "@/server/databases/database-usage";

import { customerD1 } from "../../tests/support/customer-database";
import { seedDatabaseTeam } from "../../tests/support/database-team";
import { memoryD1 } from "../../tests/support/memory-d1";
import { createOrders } from "../../tests/support/orders-table";
import { refusal } from "../../tests/support/refusal";
import { installDatabases } from "../../tests/support/stores";

vi.mock("void/db", async () => (await import("../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../tests/support/clerk")).voidEnvMock());

const FULL = 10 * 1024 ** 3;

it("refuses writes at the storage limit and keeps usage honest", async () => {
  const store = memoryD1();
  installDatabases(store);
  const { ann } = await seedDatabaseTeam();
  const orders = await createOrders(ann);
  const uuid = await customerD1(orders.databaseId);
  store.setSize(uuid, FULL);
  await db
    .update(databaseInstances)
    .set({ sizeBytes: FULL })
    .where(eq(databaseInstances.databaseId, orders.databaseId));
  expect(await refusal(addRow(ann, orders, { data: { customer__text: "x" } }))).toMatchObject({
    status: 413,
    code: "database_full",
  });
  store.setSize(uuid, 1024);
  store.failSize = true;
  const stale = await databaseUsage(ann, orders.databaseId, { force: true });
  expect(stale.state).not.toBe("measured");
  expect(stale.usedBytes === null || stale.state === "stale").toBe(true);
});
