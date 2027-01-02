import { beforeEach, expect, it, vi } from "vitest";

import { seedDatabaseTeam } from "../../tests/support/database-team";
import { refusal } from "../../tests/support/refusal";
import { installMemoryDrive } from "../../tests/support/stores";
import { createFolder } from "./create-folder";
import { createSharedDrive } from "./create-shared-drive";
import { MAX_DEPTH } from "./limits";
import { listNodes } from "./list-nodes";
import { putGrant } from "./put-grant";

vi.mock("void/db", async () => (await import("../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../tests/support/clerk")).voidEnvMock());

beforeEach(() => {
  installMemoryDrive();
});

it("refuses a folder below the deepest level", async () => {
  const { ann } = await seedDatabaseTeam();
  const { id } = await createSharedDrive(ann, "Deep");
  let parentId = "";
  for (let level = 1; level <= MAX_DEPTH; level++) {
    ({ id: parentId } = await createFolder(ann, id, { name: `Level ${level}`, parentId }));
  }
  expect(await refusal(createFolder(ann, id, { name: "Too deep", parentId }))).toMatchObject({
    status: 409,
    code: "too_deep",
    message: "Folders can be nested 24 levels deep",
  });
  const { path } = await listNodes(ann, id, { parentId });
  expect(path).toHaveLength(MAX_DEPTH);
});

it("refuses a name that is taken, a name that is not allowed and a folder that is not there", async () => {
  const { ann } = await seedDatabaseTeam();
  const { id } = await createSharedDrive(ann, "Names");
  await createFolder(ann, id, { name: "Reports" });
  const attempts = [
    [{ name: "REPORTS" }, { status: 409, code: "name_taken" }],
    [{ name: "a/b" }, { status: 400, code: "invalid_input" }],
    [
      { name: "Inside", parentId: "nd_missing" },
      { status: 404, code: "not_found" },
    ],
  ] as const;
  for (const [folder, refused] of attempts) {
    expect(await refusal(createFolder(ann, id, folder)), folder.name).toMatchObject(refused);
  }
});

it("tells a Viewer why, and hides the drive from everyone else", async () => {
  const { ann, bob, cy } = await seedDatabaseTeam();
  const { id } = await createSharedDrive(ann, "Roles");
  await putGrant(ann, id, { subjectType: "agent", subjectId: bob.agentId, role: "viewer" });
  const folder = { name: "Mine" };
  expect(await refusal(createFolder(bob, id, folder))).toMatchObject({
    status: 403,
    message: "Your role on this drive does not allow that",
  });
  expect(await refusal(createFolder(cy, id, folder))).toMatchObject({ status: 404 });
});
