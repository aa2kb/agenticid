import { expect, it, vi } from "vitest";

import { seedDatabaseTeam } from "../../tests/support/database-team";
import { refusal } from "../../tests/support/refusal";
import { installMemoryDrive } from "../../tests/support/stores";
import { createFolder } from "./create-folder";
import { createSharedDrive } from "./create-shared-drive";
import { insertNode } from "./insert-node";
import { listNodes } from "./list-nodes";

vi.mock("void/db", async () => (await import("../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../tests/support/clerk")).voidEnvMock());

it("refuses a name that came into the folder after the check", async () => {
  installMemoryDrive();
  const { ann } = await seedDatabaseTeam();
  const { id: driveId } = await createSharedDrive(ann, "Race");
  await createFolder(ann, driveId, { name: "Reports" });
  const late = {
    id: "nd_late",
    workspaceId: ann.workspaceId,
    driveId,
    parentId: "",
    name: "reports",
    nameKey: "reports",
    kind: "folder",
    contentType: "",
    sizeBytes: 0,
    objectKey: "",
  } as const;
  expect(await refusal(insertNode(ann, late))).toMatchObject({ status: 409, code: "name_taken" });
  expect((await listNodes(ann, driveId, {})).items).toHaveLength(1);
});
