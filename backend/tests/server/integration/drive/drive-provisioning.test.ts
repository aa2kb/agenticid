/** Drive: provisioning. */
import { driveBuckets, driveNodes } from "@schema";
import { expect, it as base, vi } from "vitest";
import { db, eq } from "void/db";

import { installMemoryDrive, installDrive } from "../../../support/stores";
import { driveClient } from "./drive-client";
import { requireDriveValue } from "./require-drive-value";
import { seed } from "./seed-drive-workspace";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());

const { call, shared, myDrive, upload } = driveClient;
const it = base.extend("store", { auto: true }, () => installMemoryDrive());

it("leaves a failed drive visible, and a retry uses the same bucket name", async ({ store }) => {
  const workspace = await seed();
  store.failCreate = { times: 1, error: "R2 refused the bucket (500)" };
  const made = await call(workspace.ann.key, "/v1/drives", {
    method: "POST",
    body: { name: "Flaky" },
  });
  expect(made.status).toBe(201);
  expect(made.drive.storage).toBe("failed");
  const id = made.drive.id;
  const failed = requireDriveValue(
    (await db.select().from(driveBuckets).where(eq(driveBuckets.driveId, id)))[0],
  );
  expect(failed).toMatchObject({ status: "failed", attempts: 1, readyAt: null });
  expect(failed.lastError).toContain("R2 refused");
  // Not usable while failed ...
  store.failCreate = { times: 1, error: "R2 refused the bucket (500)" };
  const refused = await upload(workspace.ann.key, id, { name: "a.txt", content: "hello" });
  expect(refused.status).toBe(503);
  expect(refused.error.code).toBe("drive_not_ready");
  expect(await db.select().from(driveNodes).where(eq(driveNodes.driveId, id))).toHaveLength(0);
  // ... and the retry converges on the one name.
  const retried = await call(workspace.ann.key, `/v1/drives/${id}/provision`, { method: "POST" });
  expect(retried.status).toBe(200);
  expect(retried.drive.storage).toBe("ready");
  const ready = requireDriveValue(
    (await db.select().from(driveBuckets).where(eq(driveBuckets.driveId, id)))[0],
  );
  expect(ready).toMatchObject({
    status: "ready",
    physicalName: failed.physicalName,
    logicalKey: failed.logicalKey,
    attempts: 3,
    lastError: "",
  });
  expect(new Set(store.creates)).toEqual(new Set([failed.physicalName]));
  expect(store.buckets.size).toBe(1);
  expect((await upload(workspace.ann.key, id, { name: "a.txt", content: "hello" })).status).toBe(
    201,
  );
});

it("treats a bucket an earlier attempt already made as success", async ({ store }) => {
  const workspace = await seed();
  const id = await shared(workspace.ann);
  const row = requireDriveValue(
    (await db.select().from(driveBuckets).where(eq(driveBuckets.driveId, id)))[0],
  );
  await db.update(driveBuckets).set({ status: "provisioning" }).where(eq(driveBuckets.id, row.id));
  expect(
    (await call(workspace.ann.key, `/v1/drives/${id}/provision`, { method: "POST" })).drive.storage,
  ).toBe("ready");
  expect(store.buckets.size).toBe(1);
});

it("converges when two attempts run at once", async ({ store }) => {
  const workspace = await seed();
  store.failCreate = { times: 1, error: "R2 refused the bucket (500)" };
  const id = await shared(workspace.ann, "Race");
  const results = await Promise.all(
    [1, 2, 3].map(() => call(workspace.ann.key, `/v1/drives/${id}/provision`, { method: "POST" })),
  );
  expect(results.every((r) => r.status === 200)).toBe(true);
  expect(store.buckets.size).toBe(1);
  expect(
    requireDriveValue((await db.select().from(driveBuckets).where(eq(driveBuckets.driveId, id)))[0])
      .status,
  ).toBe("ready");
});

it("answers 503 storage_unavailable when no storage is configured", async () => {
  installDrive(null);
  const workspace = await seed();
  const id = await myDrive(workspace.ann);
  const res = await upload(workspace.ann.key, id, { name: "a.txt", content: "hi" });
  expect(res.status).toBe(503);
  expect(res.error.code).toBe("storage_unavailable");
  expect((await call(workspace.ann.key, `/v1/drives/${id}/nodes`)).status).toBe(200);
});

it("does not store an object when the file row cannot be written", async ({ store }) => {
  const workspace = await seed();
  const id = await shared(workspace.ann);
  expect((await upload(workspace.ann.key, id, { name: "dup.txt", content: "one" })).status).toBe(
    201,
  );
  const bucket = requireDriveValue(
    (await db.select().from(driveBuckets).where(eq(driveBuckets.driveId, id)))[0],
  );
  expect((await upload(workspace.ann.key, id, { name: "DUP.txt", content: "two" })).status).toBe(
    409,
  );
  expect(requireDriveValue(store.buckets.get(bucket.physicalName)).size).toBe(1);
});
