import { driveNodes, searchPdfs } from "@schema";
import { afterEach, expect, it, vi } from "vitest";
import { db, eq } from "void/db";

import { runSearchSync } from "@/server/search/sync";

import { request } from "../../../support/app";
import { connectedBackend } from "../../../support/connected-backend";
import { volume } from "../../../support/pdf-volume";
import { searchOutput } from "../../../support/search-output";
import { installDrive, installMemoryDrive, installSearch } from "../../../support/stores";
import { api, seedWorld } from "../../../support/teams-world";
import type { Person } from "../../../support/teams-world";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/storage", async () => (await import("../../../support/storage")).voidStorageMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());
vi.mock("@/server/clerk-orgs", () => ({ memberClerkIds: async () => [] }));

afterEach(() => {
  vi.restoreAllMocks();
  installDrive(null);
  installSearch(null);
});
async function uploadRetryVolume(owner: Person): Promise<string> {
  const drive = searchOutput.resourceId(
    await api(owner, "POST", "/v1/drives", { name: "Test retry" }),
    "drive",
  );
  const res = await request(`/v1/drives/${drive}/files?name=Test-again.pdf`, {
    method: "POST",
    bearer: owner.key,
    body: volume(true),
  });
  const id = searchOutput.resourceId({ data: await res.json() }, "node");
  return id;
}
it("keeps partial writes private, retries once due and cleans orphaned text after a failed delete", async () => {
  const store = installMemoryDrive();
  const backend = connectedBackend();
  const workspace = await seedWorld();
  installSearch(backend, [workspace.workspaceId]);
  const id = await uploadRetryVolume(workspace.ann);
  const rows = async (): Promise<(typeof searchPdfs.$inferSelect)[]> =>
    db.select().from(searchPdfs).where(eq(searchPdfs.nodeId, id));
  const syncSearch = (): ReturnType<typeof runSearchSync> => runSearchSync({ now: backend.now });
  const spy = vi.spyOn(console, "error").mockImplementation(() => {});
  const put = store.put.bind(store);
  const writes = vi
    .spyOn(store, "put")
    .mockImplementationOnce(put)
    .mockRejectedValueOnce(new Error("Test unavailable"));
  await syncSearch();
  expect(await rows()).toMatchObject([{ status: "failed", attempts: 1 }]);
  const bucket = searchOutput.required(
    [...store.buckets.values()].find((b) => b.has(`nodes/${id}`)),
  );
  expect(bucket.size).toBe(2);
  const { verifiedSections } = await import("@/server/search/verified-sections");
  const hit = {
    key: `pdf-text-v1/${id}/1-100.txt`,
    instance: "test",
    text: "fragment",
    score: 1,
    at: null,
    metadata: {},
  };
  expect((await verifiedSections(workspace.workspaceId, [hit])).size).toBe(0);
  await syncSearch();
  expect(writes).toHaveBeenCalledTimes(2);
  backend.now += 16 * 60_000;
  await syncSearch();
  expect(await rows()).toMatchObject([{ status: "ready", attempts: 2 }]);
  expect(bucket.size).toBe(6);
  expect((await verifiedSections(workspace.workspaceId, [hit])).size).toBe(1);
  expect((await verifiedSections("ws_other", [hit])).size).toBe(0);
  await db.delete(driveNodes).where(eq(driveNodes.id, id));
  vi.spyOn(store, "remove").mockRejectedValueOnce(new Error("Test unavailable"));
  await syncSearch();
  expect((await verifiedSections(workspace.workspaceId, [hit])).size).toBe(0);
  expect(await rows()).toHaveLength(1);
  await syncSearch();
  expect(bucket.size).toBe(1);
  expect(await rows()).toEqual([]);
  expect(spy).toHaveBeenCalledTimes(2);
}, 30_000);
