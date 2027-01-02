import { beforeEach, expect, it, vi } from "vitest";

import { seedDatabaseTeam } from "../../tests/support/database-team";
import { refusal } from "../../tests/support/refusal";
import { installMemoryDrive } from "../../tests/support/stores";
import { createSharedDrive } from "./create-shared-drive";
import { insertDrive } from "./insert-drive";
import { MAX_SHARED_DRIVES_PER_AGENT } from "./limits";
import { listDrives } from "./list-drives";

vi.mock("void/db", async () => (await import("../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../tests/support/clerk")).voidEnvMock());

beforeEach(() => {
  installMemoryDrive();
});

it("stops at the number of Shared Drives an agent can own", async () => {
  const { ann, bob } = await seedDatabaseTeam();
  for (let count = 0; count < MAX_SHARED_DRIVES_PER_AGENT; count++) {
    await insertDrive(ann, { kind: "shared", name: `Drive ${count}` });
  }
  expect(await refusal(createSharedDrive(ann, "One more"))).toMatchObject({
    status: 409,
    code: "drive_limit",
    message: `An agent can own ${MAX_SHARED_DRIVES_PER_AGENT} Shared Drives`,
  });
  expect(await createSharedDrive(bob, "His first")).toMatchObject({ role: "owner" });
});

it("refuses a name that is not allowed before it makes anything", async () => {
  const { ann } = await seedDatabaseTeam();
  const refused = await refusal(createSharedDrive(ann, "a/b"));
  expect(refused).toMatchObject({ status: 400, code: "invalid_input" });
  const found = await listDrives(ann);
  expect(found.map(({ kind }) => kind)).toEqual(["private"]);
});
