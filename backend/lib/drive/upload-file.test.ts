import { expect, it as base, vi } from "vitest";

import { seedDatabaseTeam } from "../../tests/support/database-team";
import { refusal } from "../../tests/support/refusal";
import { installMemoryDrive } from "../../tests/support/stores";
import { createSharedDrive } from "./create-shared-drive";
import { MAX_FILE_BYTES } from "./limits";
import { listNodes } from "./list-nodes";
import { StorageError } from "./storage-error";
import { uploadFile } from "./upload-file";

vi.mock("void/db", async () => (await import("../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../tests/support/clerk")).voidEnvMock());

const it = base.extend("store", { auto: true }, () => installMemoryDrive());

it("refuses a file that is too large before it looks at the drive", async () => {
  const { ann } = await seedDatabaseTeam();
  const upload = { name: "big.bin", bytes: new ArrayBuffer(MAX_FILE_BYTES + 1) };
  expect(await refusal(uploadFile(ann, "dr_missing", upload))).toMatchObject({
    status: 413,
    code: "file_too_large",
    message: "Files can be up to 25 MiB",
  });
});

it("answers 503 and lists nothing when the bytes cannot be stored", async ({ store }) => {
  const logged = vi.spyOn(console, "error").mockReturnValue();
  const { ann } = await seedDatabaseTeam();
  const { id } = await createSharedDrive(ann, "Files");
  vi.spyOn(store, "put").mockRejectedValueOnce(new StorageError("R2 is down", 500));
  const upload = { name: "a.txt", bytes: new ArrayBuffer(1) };
  expect(await refusal(uploadFile(ann, id, upload))).toMatchObject({
    status: 503,
    code: "drive_not_ready",
    message: "The file could not be stored. Try again",
  });
  expect(logged).toHaveBeenCalledWith(
    expect.stringContaining('{"msg":"Drive upload failed","error":"StorageError 500"'),
  );
  const { items } = await listNodes(ann, id, {});
  expect(items).toEqual([]);
});
