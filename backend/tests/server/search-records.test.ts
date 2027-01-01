import { searchEvents, searchIndexes, searchOutbox, tasks } from "@schema";
import { afterEach, expect, it as base, vi } from "vitest";
import { db, eq } from "void/db";

import { cloudflareBackend } from "@/server/search/cloudflare";
import { ensureRecordsIndex } from "@/server/search/indexes";
import { runSearchSync } from "@/server/search/sync";

import { testEnv } from "../support/clerk";
import { installSearch } from "../support/stores";
import { api, seedWorld } from "../support/teams-world";

vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());
vi.mock("void/storage", async () => (await import("../support/storage")).voidStorageMock());
vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());
vi.mock("@/server/clerk-orgs", () => ({ memberClerkIds: async () => [] }));

type Item = {
  id: string;
  key: string;
  text: string;
  status: string;
  metadata: Record<string, string>;
};
/** AI Search as the app's backend, with every instance's items in memory. */
function remoteSearch() {
  const stores = new Map<string, Map<string, Item>>();
  const remote = (instance: string) => stores.get(instance)!;
  const effects = { upload: async (_name: string) => {}, remove: async () => {} };
  const client = cloudflareBackend(
    {
      create: async (opts) => {
        stores.set(String(opts.id), new Map());
      },
      get: (id) => ({
        items: {
          upload: async (key, text, { metadata }) => {
            await effects.upload(key);
            const item = { id: `item-${key}`, key, text, status: "queued", metadata };
            remote(id).set(item.id, item);
            return item;
          },
          get: (item) => ({
            info: async () => {
              const found = remote(id).get(item);
              if (!found) throw new Error("404");
              return found;
            },
          }),
          delete: async (item) => {
            await effects.remove();
            remote(id).delete(item);
          },
          list: async () => ({ result: [...remote(id).values()] }),
        },
      }),
      search: async (options) => {
        const ids = (options.ai_search_options as { instance_ids: string[] }).instance_ids;
        return {
          chunks: ids.flatMap((id) =>
            [...remote(id).values()]
              .filter((r) => r.key.startsWith("task__"))
              .map((r) => ({ score: 0.82, instance_id: id, text: r.text, item: r })),
          ),
        };
      },
    },
    { tokenId: "fixture" },
  );
  return { client, stores, remote, effects };
}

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
async function seed() {
  const w = await seedWorld();
  const list = (await api(w.ann, "POST", "/v1/tasks/lists", { name: "Plants" })).data.list.id;
  const create = async (title: string) =>
    (await api(w.ann, "POST", "/v1/tasks", { list, title })).data.task.id as string;
  const task = await create("Apple tree pruning");
  const row = await ensureRecordsIndex(w.workspaceId);
  const lookup = async () =>
    (await api(w.ann, "GET", "/v1/search?query=orchard")).data.results.map(
      (r: { title: string }) => r.title,
    );
  return { w, task, row, create, lookup };
}
const complete = ({ stores }: ReturnType<typeof remoteSearch>) => {
  for (const store of stores.values()) for (const item of store.values()) item.status = "completed";
};

it("sends only committed changes and rechecks access and text", async ({ search, run }) => {
  const { w, task, row, create, lookup } = await seed();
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
  const metadata = search.remote(row.instance).get(`item-task__${task}.md`)!.metadata;
  const revision = metadata.revision!;
  metadata.revision = "obsolete";
  expect(await lookup()).toEqual([]);
  metadata.revision = revision;
  expect(await db.select().from(searchOutbox)).toHaveLength(0);
  await expect(
    db.transaction(async (tx) => {
      await tx.update(tasks).set({ title: "Do not commit" }).where(eq(tasks.id, task));
      throw new Error("abort");
    }),
  ).rejects.toThrow("abort");
  expect(await db.select().from(searchOutbox)).toHaveLength(0);
  const second = await create("Planting");
  const key = `item-task__${second}.md`;
  const store = search.remote(row.instance);
  expect(store.has(key)).toBe(false);
  vi.spyOn(search.effects, "upload").mockRejectedValueOnce(new Error("temporary"));
  expect((await run()).failed).toBe(1);
  expect(store.has(key)).toBe(false);
  vi.spyOn(search.effects, "upload").mockImplementationOnce(async () => {
    await api(w.ann, "PATCH", `/v1/tasks/${second}`, { notes: "newer revision" });
  });
  await run();
  expect(store.get(key)?.text).not.toContain("newer revision");
  await run();
  expect(store.has(key)).toBe(false);
  await run();
  expect(store.get(key)?.text).toContain("newer revision");
  await api(w.ann, "DELETE", `/v1/tasks/${second}`);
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
  expect(next!.instance).not.toBe("ix-old");
  expect(next!.status).toBe("building");
  expect(JSON.parse(next!.spec).previous).toBe("ix-old");
  expect(search.stores.has("ix-old")).toBe(false);
});

it("keeps a verified replacement serving while writes are paused", async ({ search, run }) => {
  const { lookup } = await seed();
  await run();
  complete(search);
  expect((await run()).ready).toBe(1);
  const before = await db.select().from(searchEvents);
  const state = testEnv as typeof testEnv & { CUTOVER_READ_ONLY?: string };
  state.CUTOVER_READ_ONLY = "on";
  try {
    expect(await lookup()).toEqual(["Apple tree pruning"]);
    expect(await db.select().from(searchEvents)).toEqual(before);
    expect(await db.select().from(searchOutbox)).toEqual([]);
  } finally {
    delete state.CUTOVER_READ_ONLY;
  }
});
