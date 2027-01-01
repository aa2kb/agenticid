import { z } from "@hono/zod-openapi";
import { searchEvents, searchIndexes, searchOutbox, tasks } from "@schema";
import { afterEach, expect, it as base, vi } from "vitest";
import { db, eq } from "void/db";

import { ensureRecordsIndex } from "@/server/search/ensure-records-index";
import { runSearchSync } from "@/server/search/sync";

import { testEnv } from "../../../support/clerk";
import { searchOutput } from "../../../support/search-output";
import { installSearch } from "../../../support/stores";
import { api, seedWorld } from "../../../support/teams-world";
import { remoteSearch } from "./record-store";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/storage", async () => (await import("../../../support/storage")).voidStorageMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());
vi.mock("@/server/clerk-orgs", () => ({ memberClerkIds: async () => [] }));
const withSearch = base.extend("search", { auto: true }, async () => {
  await db.delete(searchIndexes);
  await db.delete(searchOutbox);
  const search = remoteSearch();
  installSearch(search.client);
  return search;
});
// Runs the sync job; each run is later than the waiting time after the one before.
const it = withSearch.extend("run", () => {
  let time = Date.now();
  return () => runSearchSync({ now: (time += 61_000) });
});
afterEach(() => {
  vi.restoreAllMocks();
  installSearch(null);
});
async function seed(): Promise<{
  workspace: Awaited<ReturnType<typeof seedWorld>>;
  task: string;
  row: Awaited<ReturnType<typeof ensureRecordsIndex>>;
  createTask: (title: string) => Promise<string>;
  lookup: () => Promise<string[]>;
}> {
  const workspace = await seedWorld();
  const list = searchOutput.resourceId(
    await api(workspace.ann, "POST", "/v1/tasks/lists", { name: "Plants" }),
    "list",
  );
  const createTask = async (title: string): Promise<string> =>
    searchOutput.resourceId(await api(workspace.ann, "POST", "/v1/tasks", { list, title }), "task");
  const task = await createTask("Apple tree pruning");
  const row = await ensureRecordsIndex(workspace.workspaceId);
  const lookup = async (): Promise<string[]> =>
    searchOutput
      .page((await api(workspace.ann, "GET", "/v1/search?query=orchard")).data)
      .results.map((result) => result.title);

  return { workspace, task, row, createTask, lookup };
}
const complete = ({ stores }: ReturnType<typeof remoteSearch>): void => {
  for (const store of stores.values()) for (const item of store.values()) item.status = "completed";
};

async function checkRollback(task: string): Promise<void> {
  expect(await db.select().from(searchOutbox)).toHaveLength(0);
  await expect(
    db.transaction(async (tx) => {
      await tx.update(tasks).set({ title: "Do not commit" }).where(eq(tasks.id, task));
      throw new Error("abort");
    }),
  ).rejects.toThrow("abort");
  expect(await db.select().from(searchOutbox)).toHaveLength(0);
}
it("sends only committed changes and rechecks access and text", async ({ search, run }) => {
  const { workspace, task, row, createTask, lookup } = await seed();
  const other = await seedWorld();
  const otherRow = await ensureRecordsIndex(other.workspaceId);
  expect(await lookup()).toEqual([]);
  expect(search.stores.size).toBe(0);
  expect((await run()).created).toBe(2);
  expect(search.remote(row.instance).has(`item-task__${task}.md`)).toBe(true);
  expect(search.remote(otherRow.instance).has(`item-task__${task}.md`)).toBe(false);
  expect((await run()).ready).toBe(0);
  complete(search);
  expect((await run()).ready).toBe(2);
  expect(await lookup()).toEqual(["Apple tree pruning"]);
  const metadata = searchOutput.required(
    search.remote(row.instance).get(`item-task__${task}.md`),
  ).metadata;
  const revision = searchOutput.required(metadata.revision);
  metadata.revision = "obsolete";
  expect(await lookup()).toEqual([]);
  metadata.revision = revision;
  await checkRollback(task);
  const second = await createTask("Planting");
  const key = `item-task__${second}.md`;
  const store = search.remote(row.instance);
  expect(store.has(key)).toBe(false);
  vi.spyOn(search.effects, "upload").mockRejectedValueOnce(new Error("temporary"));
  expect((await run()).failed).toBe(1);
  expect(store.has(key)).toBe(false);
  vi.spyOn(search.effects, "upload").mockImplementationOnce(async () => {
    await api(workspace.ann, "PATCH", `/v1/tasks/${second}`, { notes: "newer revision" });
  });
  await run();
  expect(store.get(key)?.text).not.toContain("newer revision");
  await run();
  expect(store.has(key)).toBe(false);
  await run();
  expect(store.get(key)?.text).toContain("newer revision");
  await api(workspace.ann, "DELETE", `/v1/tasks/${second}`);
  vi.spyOn(search.effects, "remove").mockRejectedValueOnce(new Error("temporary"));
  expect((await run()).failed).toBe(1);
  expect(store.has(key)).toBe(true);
  expect(await lookup()).toEqual(["Apple tree pruning"]);
  await run();
  expect(store.has(key)).toBe(false);
  await run();
  expect(await db.select().from(searchOutbox)).toHaveLength(0);
});

it("never sends a migrated workspace to its old connected instance", async ({ search, run }) => {
  const { row } = await seed();
  await db
    .update(searchIndexes)
    .set({ instance: "ix-old", signature: "src-records-v1", status: "ready" })
    .where(eq(searchIndexes.id, row.id));
  await run();
  const [next] = await db.select().from(searchIndexes);
  expect(searchOutput.required(next).instance).not.toBe("ix-old");
  expect(searchOutput.required(next).status).toBe("building");
  expect(
    z.object({ previous: z.string() }).parse(JSON.parse(searchOutput.required(next).spec)).previous,
  ).toBe("ix-old");
  expect(search.stores.has("ix-old")).toBe(false);
});

it("keeps a verified replacement serving while writes are paused", async ({ search, run }) => {
  const { lookup } = await seed();
  await run();
  complete(search);
  expect((await run()).ready).toBe(1);
  const before = await db.select().from(searchEvents);
  const state: typeof testEnv & { CUTOVER_READ_ONLY?: string } = testEnv;
  state.CUTOVER_READ_ONLY = "on";
  try {
    expect(await lookup()).toEqual(["Apple tree pruning"]);
    expect(await db.select().from(searchEvents)).toEqual(before);
    expect(await db.select().from(searchOutbox)).toEqual([]);
  } finally {
    delete state.CUTOVER_READ_ONLY;
  }
});
