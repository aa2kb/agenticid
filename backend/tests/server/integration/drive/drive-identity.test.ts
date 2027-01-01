/** Drive: names, slugs and endpoints are free to change. */
import { agents, driveBuckets, driveNodes, drives, workspaces } from "@schema";
import { expect, it as base, vi } from "vitest";
import { db, eq } from "void/db";
import { z } from "zod";

import { installMemoryDrive } from "../../../support/stores";
import { driveClient } from "./drive-client";
import { requireDriveValue } from "./require-drive-value";
import { seed } from "./seed-drive-workspace";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());

const { call, shared, upload } = driveClient;
const now = new Date();
const it = base.extend("store", { auto: true }, () => installMemoryDrive());

/** Why the database refused a write. The driver wraps trigger messages, so this includes the cause. */
async function refusal(pending: PromiseLike<unknown>): Promise<string> {
  try {
    await pending;
  } catch (error) {
    expect(error, "the database should have refused").not.toBeNull();
    const reason = z.object({ message: z.string() });
    const failure = reason.extend({ cause: reason.optional() }).parse(error);
    return `${failure.message} ${failure.cause?.message ?? ""}`;
  }
  throw new Error("The database should have refused the write");
}

it("renames a drive and a workspace without touching the stored files", async ({ store }) => {
  const workspace = await seed();
  const id = await shared(workspace.ann);
  const file = (await upload(workspace.ann.key, id, { name: "a.txt", content: "hello" })).node;
  const bucketBefore = requireDriveValue(
    (await db.select().from(driveBuckets).where(eq(driveBuckets.driveId, id)))[0],
  );
  const nodeBefore = requireDriveValue(
    (await db.select().from(driveNodes).where(eq(driveNodes.id, file.id)))[0],
  );
  const wsBefore = requireDriveValue(
    (await db.select().from(workspaces).where(eq(workspaces.id, workspace.workspaceId)))[0],
  );
  const snapshot = [...store.buckets.keys()];

  const renamed = await call(workspace.ann.key, `/v1/drives/${id}`, {
    method: "PATCH",
    body: { name: "Renamed drive" },
  });
  expect(renamed.drive.name).toBe("Renamed drive");
  await db
    .update(workspaces)
    .set({ slug: "brand-new-slug", name: "A whole new name" })
    .where(eq(workspaces.id, workspace.workspaceId));
  await db
    .update(agents)
    .set({ slug: "ann-renamed", displayName: "Ann Renamed" })
    .where(eq(agents.id, workspace.ann.id));

  expect((await db.select().from(driveBuckets).where(eq(driveBuckets.driveId, id)))[0]).toEqual(
    bucketBefore,
  );
  expect((await db.select().from(driveNodes).where(eq(driveNodes.id, file.id)))[0]).toEqual(
    nodeBefore,
  );
  expect(
    requireDriveValue(
      (await db.select().from(workspaces).where(eq(workspaces.id, workspace.workspaceId)))[0],
    ).teamUuid,
  ).toBe(wsBefore.teamUuid);
  expect([...store.buckets.keys()]).toEqual(snapshot);
  expect(store.creates).toHaveLength(1);
  expect(
    new TextDecoder().decode(
      (await call(workspace.ann.key, `/v1/drives/${id}/files/${file.id}/content`)).bytes,
    ),
  ).toBe("hello");
});

it("refuses to change the team UUID, the bucket identity or an object key", async () => {
  const workspace = await seed();
  const id = await shared(workspace.ann);
  const node = (await upload(workspace.ann.key, id, { name: "a.txt", content: "x" })).node;
  expect(
    await refusal(
      db
        .update(workspaces)
        .set({ teamUuid: crypto.randomUUID() })
        .where(eq(workspaces.id, workspace.workspaceId)),
    ),
  ).toMatch(/immutable/);
  for (const change of [
    { teamUuid: crypto.randomUUID() },
    { bucketUuid: crypto.randomUUID() },
    { logicalKey: "x_y" },
    { physicalName: "other" },
    { driveId: "drv_other" },
  ]) {
    expect(
      await refusal(db.update(driveBuckets).set(change).where(eq(driveBuckets.driveId, id))),
    ).toMatch(/immutable/);
  }
  expect(
    await refusal(
      db.update(driveNodes).set({ objectKey: "nodes/other" }).where(eq(driveNodes.id, node.id)),
    ),
  ).toMatch(/immutable/);
  expect(
    await refusal(db.update(drives).set({ workspaceId: "ws_other" }).where(eq(drives.id, id))),
  ).toMatch(/immutable/);
});

it("rejects a bucket row that does not match the workspace team UUID", async () => {
  const workspace = await seed();
  const id = await shared(workspace.ann);
  const bucketUuid = crypto.randomUUID();
  const wrong = {
    id: "db_x",
    workspaceId: workspace.workspaceId,
    driveId: id,
    teamUuid: crypto.randomUUID(),
    bucketUuid,
    logicalKey: `x_${bucketUuid}`,
    physicalName: "abc",
    createdAt: now,
    updatedAt: now,
  };
  await expect(db.insert(driveBuckets).values(wrong)).rejects.toThrow();
});
