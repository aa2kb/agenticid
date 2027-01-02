import { driveBuckets } from "@schema";
import { expect, it as base, vi } from "vitest";
import { db, eq } from "void/db";

import { seedDatabaseTeam } from "../../tests/support/database-team";
import { refusal } from "../../tests/support/refusal";
import { installDrive, installMemoryDrive } from "../../tests/support/stores";
import type { Who } from "./access";
import { createFolder } from "./create-folder";
import { createSharedDrive } from "./create-shared-drive";
import { readFile } from "./read-file";
import { StorageError } from "./storage-error";
import { uploadFile } from "./upload-file";

vi.mock("void/db", async () => (await import("../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../tests/support/clerk")).voidEnvMock());

const it = base.extend("store", { auto: true }, () => installMemoryDrive());

async function seedFile(): Promise<{ ann: Who; cy: Who; driveId: string; nodeId: string }> {
  const { ann, cy } = await seedDatabaseTeam();
  const { id: driveId } = await createSharedDrive(ann, "Files");
  const upload = { name: "a.txt", bytes: new ArrayBuffer(4) };
  const { id: nodeId } = await uploadFile(ann, driveId, upload);
  return { ann, cy, driveId, nodeId };
}

it("says the file could not be read when the store fails", async ({ store }) => {
  const logged = vi.spyOn(console, "error").mockReturnValue();
  const { ann, driveId, nodeId } = await seedFile();
  const unreadable = {
    status: 503,
    code: "drive_not_ready",
    message: "The file could not be read. Try again",
  };
  for (const failure of [new StorageError("R2 is down", 500), new TypeError("network")]) {
    vi.spyOn(store, "get").mockRejectedValueOnce(failure);
    const read = readFile(ann, { driveId, nodeId, download: false });
    expect(await refusal(read), failure.name).toMatchObject(unreadable);
  }
  expect(logged).toHaveBeenCalledWith(
    expect.stringContaining('{"msg":"Drive read failed","error":"StorageError 500"'),
  );
});

it("answers 404 for a folder, a file without its bytes and a drive of someone else", async ({
  store,
}) => {
  const { ann, cy, driveId, nodeId } = await seedFile();
  const folder = await createFolder(ann, driveId, { name: "Folder" });
  const file = { driveId, nodeId, download: false };
  expect(await refusal(readFile(ann, { ...file, nodeId: folder.id }))).toMatchObject({
    status: 404,
  });
  expect(await refusal(readFile(cy, file))).toMatchObject({ status: 404 });
  store.buckets.clear();
  expect(await refusal(readFile(ann, file))).toMatchObject({ status: 404 });
});

it("says when the bucket is not ready and when no storage is configured", async () => {
  const { ann, driveId, nodeId } = await seedFile();
  const file = { driveId, nodeId, download: false };
  installDrive(null);
  expect(await refusal(readFile(ann, file))).toMatchObject({
    status: 503,
    code: "storage_unavailable",
  });
  await db.update(driveBuckets).set({ status: "failed" }).where(eq(driveBuckets.driveId, driveId));
  expect(await refusal(readFile(ann, file))).toMatchObject({
    status: 503,
    message: "The drive's storage is not ready yet. Try again",
  });
});
