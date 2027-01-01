/** Drive: transferring ownership. */
import { agentTeams, driveBuckets, driveGrants, drives } from "@schema";
import { expect, it as base, vi } from "vitest";
import { db, eq } from "void/db";

import { installMemoryDrive } from "../../../support/stores";
import { driveClient } from "./drive-client";
import type { DriveReply } from "./drive-reply";
import { requireDriveValue } from "./require-drive-value";
import type { Person } from "./seed-drive-workspace";
import { seed } from "./seed-drive-workspace";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());

const { call, shared, grant, upload } = driveClient;
const now = new Date();
const it = base.extend("store", { auto: true }, () => installMemoryDrive());

function compareGrants(left: string[], right: string[]): number {
  return left.join(",").localeCompare(right.join(","));
}

const transfer = (owner: Person, id: string, agentId: string): Promise<DriveReply> =>
  call(owner.key, `/v1/drives/${id}/transfer`, { method: "POST", body: { agentId } });
const owners = async (id: string): Promise<string> =>
  requireDriveValue((await db.select().from(drives).where(eq(drives.id, id)))[0]).ownerAgentId;

it("swaps the owner in one step: grants, storage and files stay", async ({ store }) => {
  const workspace = await seed();
  const id = await shared(workspace.ann);
  const file = (await upload(workspace.ann.key, id, { name: "a.txt", content: "hello" })).node;
  await grant(workspace.ann, id, { subjectId: workspace.bob.id, role: "editor" });
  await grant(workspace.ann, id, { subjectId: workspace.cy.id, role: "viewer" });
  const before = requireDriveValue(
    (await db.select().from(driveBuckets).where(eq(driveBuckets.driveId, id)))[0],
  );
  const createsBefore = [...store.creates];

  const res = await transfer(workspace.ann, id, workspace.bob.id);
  expect(res.status).toBe(200);
  expect(res.drive).toMatchObject({ role: "editor", owner: { id: workspace.bob.id } });
  expect(await owners(id)).toBe(workspace.bob.id);

  const rows = await db.select().from(driveGrants).where(eq(driveGrants.driveId, id));
  expect(rows.map((row) => [row.subjectId, row.role]).toSorted(compareGrants)).toEqual(
    [
      [workspace.ann.id, "editor"],
      [workspace.cy.id, "viewer"],
    ].toSorted(compareGrants),
  );
  // Storage is untouched: same bucket row, no bucket created or copied, same object.
  expect((await db.select().from(driveBuckets).where(eq(driveBuckets.driveId, id)))[0]).toEqual(
    before,
  );
  expect(store.creates).toEqual(createsBefore);
  expect(
    new TextDecoder().decode(
      (await call(workspace.cy.key, `/v1/drives/${id}/files/${file.id}/content`)).bytes,
    ),
  ).toBe("hello");

  // Only the new owner manages access now.
  expect(
    (await grant(workspace.ann, id, { subjectId: workspace.cy.id, role: "editor" })).status,
  ).toBe(403);
  expect((await transfer(workspace.ann, id, workspace.cy.id)).status).toBe(403);
  expect((await call(workspace.ann.key, `/v1/drives/${id}/grants`)).status).toBe(403);
  expect(
    (await grant(workspace.bob, id, { subjectId: workspace.cy.id, role: "editor" })).status,
  ).toBe(200);
  expect(
    (await upload(workspace.ann.key, id, { name: "again.txt", content: "as editor" })).status,
  ).toBe(201);
});

it("keeps exactly one owner and rejects non-owners, teams, strangers, itself and a stale second transfer", async () => {
  const [workspace, other] = [await seed(), await seed()];
  await db.insert(agentTeams).values({
    id: `tm_a_${workspace.workspaceId}`,
    workspaceId: workspace.workspaceId,
    name: "Team",
    nameKey: "team",
    createdAt: now,
    updatedAt: now,
  });
  const id = await shared(workspace.ann);
  expect((await transfer(workspace.bob, id, workspace.bob.id)).status).toBe(404);
  expect((await transfer(workspace.ann, id, `tm_a_${workspace.workspaceId}`)).status).toBe(422);
  expect((await transfer(workspace.ann, id, other.bob.id)).status).toBe(422);
  expect((await transfer(workspace.ann, id, "ag_nobody")).status).toBe(422);
  expect((await transfer(workspace.ann, id, workspace.ann.id)).status).toBe(409);
  expect(await owners(id)).toBe(workspace.ann.id);
  expect(await db.select().from(driveGrants).where(eq(driveGrants.driveId, id))).toHaveLength(0);

  expect((await transfer(workspace.ann, id, workspace.bob.id)).status).toBe(200);
  // Ann sends the transfer again, or another one: she is no longer the owner.
  expect((await transfer(workspace.ann, id, workspace.bob.id)).status).toBe(403);
  expect((await transfer(workspace.ann, id, workspace.cy.id)).status).toBe(403);
  expect(await owners(id)).toBe(workspace.bob.id);
});

it("lets only one of two conflicting transfers win, and leaves one owner and a consistent grant table", async () => {
  const workspace = await seed();
  const id = await shared(workspace.ann);
  const results = await Promise.all([
    transfer(workspace.ann, id, workspace.bob.id),
    transfer(workspace.ann, id, workspace.cy.id),
  ]);
  const statuses = results.map((r) => r.status).toSorted((left, right) => left - right);
  expect(statuses[0]).toBe(200);
  expect([403, 409]).toContain(statuses[1]);
  const drive = requireDriveValue((await db.select().from(drives).where(eq(drives.id, id)))[0]);
  expect([workspace.bob.id, workspace.cy.id]).toContain(drive.ownerAgentId);
  const grants = await db.select().from(driveGrants).where(eq(driveGrants.driveId, id));
  expect(grants.map((g) => g.subjectId)).toEqual([workspace.ann.id]);
  expect(grants.some((g) => g.subjectId === drive.ownerAgentId)).toBe(false);
});

it("clears the new owner's own grant, because the owner is never a grant", async () => {
  const workspace = await seed();
  const id = await shared(workspace.ann);
  await grant(workspace.ann, id, { subjectId: workspace.bob.id, role: "viewer" });
  await transfer(workspace.ann, id, workspace.bob.id);
  const rows = await db.select().from(driveGrants).where(eq(driveGrants.driveId, id));
  expect(rows.map((r) => r.subjectId)).toEqual([workspace.ann.id]);
  await expect(
    db.insert(driveGrants).values({
      id: "gr_x",
      workspaceId: workspace.workspaceId,
      driveId: id,
      subjectType: "agent",
      subjectId: workspace.bob.id,
      role: "viewer",
      grantedByAgentId: workspace.bob.id,
      createdAt: now,
    }),
  ).rejects.toThrow();
});
