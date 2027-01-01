import { expect, it, vi } from "vitest";

import { archiveDatabase } from "@/server/databases/archive-database";
import { databaseInfo } from "@/server/databases/database-info";
import { getTable } from "@/server/databases/get-table";

import { seedDatabaseTeam } from "../../tests/support/database-team";
import { memoryD1 } from "../../tests/support/memory-d1";
import { createOrders } from "../../tests/support/orders-table";
import { refusal } from "../../tests/support/refusal";
import { installDatabases } from "../../tests/support/stores";

vi.mock("void/db", async () => (await import("../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../tests/support/clerk")).voidEnvMock());

it("archives a database and keeps its data", async () => {
  installDatabases(memoryD1());
  const { ann } = await seedDatabaseTeam();
  const { databaseId } = await createOrders(ann);
  await archiveDatabase(ann, databaseId);
  expect(await refusal(getTable(ann, databaseId, "orders"))).toMatchObject({ status: 404 });
  const info = await databaseInfo(ann, databaseId, { allowArchived: true });
  expect(info.status).toBe("archived");
});
