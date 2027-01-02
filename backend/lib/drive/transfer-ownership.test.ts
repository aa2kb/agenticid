import { beforeEach, expect, it, vi } from "vitest";

import { seedDatabaseTeam } from "../../tests/support/database-team";
import { refusal } from "../../tests/support/refusal";
import { installMemoryDrive } from "../../tests/support/stores";
import { createSharedDrive } from "./create-shared-drive";
import { driveInfo } from "./drive-info";
import { renameDrive } from "./rename-drive";
import { transferOwnership } from "./transfer-ownership";

vi.mock("void/db", async () => (await import("../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../tests/support/clerk")).voidEnvMock());

beforeEach(() => {
  installMemoryDrive();
});

it("says why a drive cannot go to someone", async () => {
  const { ann } = await seedDatabaseTeam();
  const other = await seedDatabaseTeam();
  const { id } = await createSharedDrive(ann, "Handover");
  const attempts = [
    [ann.agentId, { status: 409, code: "already_owner" }],
    ["tm_team", { status: 422, code: "invalid_owner" }],
    [other.bob.agentId, { status: 422, code: "invalid_owner" }],
  ] as const;
  for (const [newOwnerId, refused] of attempts) {
    expect(await refusal(transferOwnership(ann, id, newOwnerId)), newOwnerId).toMatchObject(
      refused,
    );
  }
  expect(await driveInfo(ann, id)).toMatchObject({ role: "owner" });
});

it("leaves the previous owner as an Editor, who can no longer rename the drive", async () => {
  const { ann, bob } = await seedDatabaseTeam();
  const { id } = await createSharedDrive(ann, "Handover");
  expect(await transferOwnership(ann, id, bob.agentId)).toMatchObject({ role: "editor" });
  expect(await refusal(renameDrive(ann, id, "Mine again"))).toMatchObject({
    status: 403,
    message: "Only the owner can rename a Shared Drive",
  });
  expect(await renameDrive(bob, id, "His now")).toMatchObject({ name: "His now", role: "owner" });
});
