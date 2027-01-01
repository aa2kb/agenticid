/** Drive: My Drive. */
import { driveBuckets, driveGrants, drives } from "@schema";
import { expect, it as base, vi } from "vitest";
import { and, db, eq } from "void/db";

import { installMemoryDrive } from "../../../support/stores";
import { driveClient } from "./drive-client";
import { requireDriveValue } from "./require-drive-value";
import { seed } from "./seed-drive-workspace";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());

const { call, myDrive, grant, upload } = driveClient;
const now = new Date();
const it = base.extend("store", { auto: true }, () => installMemoryDrive());

it("is created on first use, private to its agent and one per agent", async () => {
  const workspace = await seed();
  const first = await call(workspace.ann.key, "/v1/drives");
  expect(first.status).toBe(200);
  expect(first.drives).toMatchObject([
    { kind: "private", name: "My Drive", role: "owner", owner: { id: workspace.ann.id } },
  ]);
  const again = await call(workspace.ann.key, "/v1/drives");
  expect(again.drives).toHaveLength(1);
  expect(again.drives[0].id).toBe(first.drives[0].id);
  // The same workspace's other agent has a drive of its own and cannot see Ann's.
  const bob = await call(workspace.bob.key, "/v1/drives");
  expect(bob.drives[0].id).not.toBe(first.drives[0].id);
  const id = first.drives[0].id;
  for (const path of [`/v1/drives/${id}`, `/v1/drives/${id}/nodes`, `/v1/drives/${id}/grants`]) {
    expect((await call(workspace.bob.key, path)).status).toBe(404);
  }
  expect((await upload(workspace.bob.key, id, { name: "x.txt", content: "hi" })).status).toBe(404);
});

it("two first calls at once still leave one private drive", async () => {
  const workspace = await seed();
  await Promise.all([
    call(workspace.ann.key, "/v1/drives"),
    call(workspace.ann.key, "/v1/drives"),
    call(workspace.ann.key, "/v1/drives"),
  ]);
  expect(
    await db
      .select()
      .from(drives)
      .where(and(eq(drives.workspaceId, workspace.workspaceId), eq(drives.kind, "private"))),
  ).toHaveLength(1);
});

it("cannot be shared, renamed or handed over", async () => {
  const workspace = await seed();
  const id = await myDrive(workspace.ann);
  expect(
    (await grant(workspace.ann, id, { subjectId: workspace.bob.id, role: "viewer" })).status,
  ).toBe(409);
  expect(
    (
      await call(workspace.ann.key, `/v1/drives/${id}`, {
        method: "PATCH",
        body: { name: "Other" },
      })
    ).status,
  ).toBe(409);
  expect(
    (
      await call(workspace.ann.key, `/v1/drives/${id}/transfer`, {
        method: "POST",
        body: { agentId: workspace.bob.id },
      })
    ).status,
  ).toBe(409);
  // The database refuses it as well, whatever the code does.
  await expect(
    db.insert(driveGrants).values({
      id: "gr_x",
      workspaceId: workspace.workspaceId,
      driveId: id,
      subjectType: "agent",
      subjectId: workspace.bob.id,
      role: "viewer",
      grantedByAgentId: workspace.ann.id,
      createdAt: now,
    }),
  ).rejects.toThrow();
});

it("gets its bucket with the first file, not before", async ({ store }) => {
  const workspace = await seed();
  const id = await myDrive(workspace.ann);
  expect(store.creates).toEqual([]);
  expect((await upload(workspace.ann.key, id, { name: "hello.txt", content: "hi" })).status).toBe(
    201,
  );
  const bucket = requireDriveValue(
    (await db.select().from(driveBuckets).where(eq(driveBuckets.driveId, id)))[0],
  );
  expect(store.creates).toEqual([bucket.physicalName]);
  expect(bucket.status).toBe("ready");
});
