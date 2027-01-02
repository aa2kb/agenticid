import { expect, it, vi } from "vitest";

import { seedDatabaseTeam } from "../../tests/support/database-team";
import { memoryD1 } from "../../tests/support/memory-d1";
import { refusal } from "../../tests/support/refusal";
import { installDatabases } from "../../tests/support/stores";
import { createDatabase } from "./create-database";

vi.mock("void/db", async () => (await import("../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../tests/support/clerk")).voidEnvMock());
// Two requests at the same moment both find the name free.
vi.mock("./is-name-taken", () => ({ isNameTaken: async () => false }));

it("refuses the second new database with the name", async () => {
  installDatabases(memoryD1());
  const { ann } = await seedDatabaseTeam();
  await createDatabase(ann, { name: "Orders" });
  expect(await refusal(createDatabase(ann, { name: "orders" }))).toMatchObject({
    status: 409,
    code: "name_taken",
    message: 'There is already a database called "orders" in your personal databases',
  });
});
