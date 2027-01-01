/** Drive: storage: one private bucket per drive. */
import { driveBuckets, workspaces } from "@schema";
import { expect, it as base, vi } from "vitest";
import { db, eq } from "void/db";

import { installMemoryDrive } from "../../../support/stores";
import { driveClient } from "./drive-client";
import { requireDriveValue } from "./require-drive-value";
import { seed } from "./seed-drive-workspace";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());

const { call, shared, grant, upload } = driveClient;
const it = base.extend("store", { auto: true }, () => installMemoryDrive());

it("maps the drive to the workspace UUID and its own stored bucket name", async ({ store }) => {
  const workspace = await seed();
  const id = await shared(workspace.ann);
  const bucket = requireDriveValue(
    (await db.select().from(driveBuckets).where(eq(driveBuckets.driveId, id)))[0],
  );
  const ws = requireDriveValue(
    (await db.select().from(workspaces).where(eq(workspaces.id, workspace.workspaceId)))[0],
  );
  expect(bucket).toMatchObject({
    workspaceId: workspace.workspaceId,
    teamUuid: ws.teamUuid,
    status: "ready",
    attempts: 1,
    lastError: "",
  });
  expect(bucket.logicalKey).toBe(`${bucket.teamUuid}_${bucket.bucketUuid}`);
  expect(bucket.physicalName).toMatch(/^[a-z2-7]{26}-[a-z2-7]{26}$/);
  expect(store.creates).toEqual([bucket.physicalName]);
});

it("gives each drive its own bucket, in each workspace", async () => {
  const [firstWorkspace, secondWorkspace] = [await seed(), await seed()];
  await shared(firstWorkspace.ann, "One");
  await shared(firstWorkspace.ann, "Two");
  await shared(secondWorkspace.ann, "One");
  const rows = (await db.select().from(driveBuckets)).filter((row) =>
    [firstWorkspace.workspaceId, secondWorkspace.workspaceId].includes(row.workspaceId),
  );
  expect(rows).toHaveLength(3);
  expect(new Set(rows.map((r) => r.physicalName)).size).toBe(rows.length);
  expect(new Set(rows.map((r) => r.bucketUuid)).size).toBe(rows.length);
  expect(
    new Set(rows.filter((r) => r.workspaceId === firstWorkspace.workspaceId).map((r) => r.teamUuid))
      .size,
  ).toBe(1);
  expect(new Set(rows.map((r) => r.teamUuid)).size).toBe(2);
});

it("never shows the physical name or the logical key in an answer", async () => {
  const workspace = await seed();
  const id = await shared(workspace.ann);
  await upload(workspace.ann.key, id, { name: "a.txt", content: "text" });
  const bucket = requireDriveValue(
    (await db.select().from(driveBuckets).where(eq(driveBuckets.driveId, id)))[0],
  );
  const node = requireDriveValue(
    (await call(workspace.ann.key, `/v1/drives/${id}/nodes`)).listing.items[0],
  );
  const answers = [
    await call(workspace.ann.key, "/v1/drives"),
    await call(workspace.ann.key, `/v1/drives/${id}`),
    await call(workspace.ann.key, `/v1/drives/${id}/nodes`),
    await call(workspace.ann.key, `/v1/drives/${id}/files/${node.id}`),
    await call(workspace.ann.key, `/v1/drives/${id}/files/${node.id}/content`),
  ];
  const text = answers
    .map(
      (answer) =>
        (answer.data instanceof Uint8Array ? "" : JSON.stringify(answer.data)) +
        JSON.stringify([...answer.headers]),
    )
    .join("\n");
  for (const secret of [
    bucket.physicalName,
    bucket.logicalKey,
    bucket.bucketUuid,
    bucket.teamUuid,
  ]) {
    expect(text).not.toContain(secret);
  }
});

it("keeps each workspace's files in its own bucket, without crossing", async ({ store }) => {
  const [firstWorkspace, secondWorkspace] = [await seed(), await seed()];
  const mine = await shared(firstWorkspace.ann);
  const theirs = await shared(secondWorkspace.ann);
  const file = (
    await upload(firstWorkspace.ann.key, mine, { name: "secret.txt", content: "alpha" })
  ).node;
  await upload(secondWorkspace.ann.key, theirs, { name: "other.txt", content: "beta" });
  const bucketA = requireDriveValue(
    (await db.select().from(driveBuckets).where(eq(driveBuckets.driveId, mine)))[0],
  );
  const bucketB = requireDriveValue(
    (await db.select().from(driveBuckets).where(eq(driveBuckets.driveId, theirs)))[0],
  );
  expect([...requireDriveValue(store.buckets.get(bucketA.physicalName)).keys()]).toHaveLength(1);
  expect([...requireDriveValue(store.buckets.get(bucketB.physicalName)).keys()]).toHaveLength(1);
  // Another workspace's agent cannot reach the drive, a file, a listing or the grants, even knowing every id.
  for (const path of [
    `/v1/drives/${mine}`,
    `/v1/drives/${mine}/nodes`,
    `/v1/drives/${mine}/files/${file.id}`,
    `/v1/drives/${mine}/files/${file.id}/content`,
    `/v1/drives/${mine}/grants`,
  ]) {
    expect((await call(secondWorkspace.ann.key, path)).status).toBe(404);
  }
  expect(
    (await upload(secondWorkspace.ann.key, mine, { name: "x.txt", content: "no" })).status,
  ).toBe(404);
  expect(
    (await grant(secondWorkspace.ann, mine, { subjectId: secondWorkspace.bob.id, role: "viewer" }))
      .status,
  ).toBe(404);
  // A drive of the other workspace cannot be used to read this file by id either.
  expect(
    (await call(secondWorkspace.ann.key, `/v1/drives/${theirs}/files/${file.id}/content`)).status,
  ).toBe(404);
  expect((await call(secondWorkspace.ann.key, "/v1/drives")).drives.map((d) => d.id)).not.toContain(
    mine,
  );
});
