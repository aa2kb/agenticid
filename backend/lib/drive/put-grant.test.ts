import { beforeEach, expect, it, vi } from "vitest";

import { seedDatabaseTeam } from "../../tests/support/database-team";
import { refusal } from "../../tests/support/refusal";
import { installMemoryDrive } from "../../tests/support/stores";
import { createSharedDrive } from "./create-shared-drive";
import { listGrants } from "./list-grants";
import { privateDrive } from "./private-drive";
import { putGrant } from "./put-grant";
import { removeGrant } from "./remove-grant";

vi.mock("void/db", async () => (await import("../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../tests/support/clerk")).voidEnvMock());

beforeEach(() => {
  installMemoryDrive();
});

it("refuses the owner, strangers and teams the owner is not in", async () => {
  const { ann } = await seedDatabaseTeam();
  const other = await seedDatabaseTeam();
  const { id } = await createSharedDrive(ann, "Shared");
  const attempts = [
    [
      { subjectType: "agent", subjectId: ann.agentId },
      { status: 409, code: "owner_has_access" },
    ],
    [
      { subjectType: "agent", subjectId: other.bob.agentId },
      { status: 422, message: "Pick an active agent of this workspace" },
    ],
    [
      { subjectType: "team", subjectId: "tm_missing" },
      { status: 422, message: "Pick All Agents or an active team you belong to" },
    ],
  ] as const;
  for (const [subject, refused] of attempts) {
    const attempt = putGrant(ann, id, { ...subject, role: "viewer" });
    expect(await refusal(attempt), subject.subjectId).toMatchObject(refused);
  }
  const { grants } = await listGrants(ann, id);
  expect(grants).toEqual([]);
});

it("keeps sharing to the owner, and My Drive to itself", async () => {
  const { ann, bob, cy } = await seedDatabaseTeam();
  const { id } = await createSharedDrive(ann, "Shared");
  const grant = { subjectType: "agent", subjectId: bob.agentId, role: "editor" } as const;
  await putGrant(ann, id, grant);
  const toCy = { ...grant, subjectId: cy.agentId };
  expect(await refusal(putGrant(bob, id, toCy))).toMatchObject({
    status: 403,
    message: "Only the owner can manage who has access",
  });
  expect(await refusal(putGrant(cy, id, toCy))).toMatchObject({ status: 404 });
  const mine = await privateDrive(ann);
  expect(await refusal(putGrant(ann, mine.id, grant))).toMatchObject({
    status: 409,
    code: "private_drive",
  });
});

it("removes a grant once, and only through its own drive", async () => {
  const { ann, bob } = await seedDatabaseTeam();
  const { id } = await createSharedDrive(ann, "Shared");
  const { id: elsewhere } = await createSharedDrive(ann, "Elsewhere");
  const subject = { subjectType: "agent", subjectId: bob.agentId } as const;
  const { id: grantId } = await putGrant(ann, id, { ...subject, role: "viewer" });
  const unknown = { status: 404, code: "not_found" };
  const fromElsewhere = removeGrant(ann, { driveId: elsewhere, grantId });
  expect(await refusal(fromElsewhere)).toMatchObject(unknown);
  await removeGrant(ann, { driveId: id, grantId });
  expect(await refusal(removeGrant(ann, { driveId: id, grantId }))).toMatchObject(unknown);
});
