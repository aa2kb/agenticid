import { createHash } from "node:crypto";

import { agents, driveNodes, searchIndexes, searchPdfs } from "@schema";
import { afterEach, expect, it, vi } from "vitest";
import { db, eq } from "void/db";

import { memoryStore, useStore } from "@/server/drive/store";
import { actorForKey } from "@/server/keys/actor";
import { useBackend } from "@/server/search/backend";
import { consoleSearch } from "@/server/search/console";
import { pagePassage } from "@/server/search/pdf-hits";
import { runSearchSync } from "@/server/search/sync";
import { callerForActor } from "@/server/teams/caller";

import { request } from "../support/app";
import { connectedBackend } from "../support/connected-backend";
import { volume } from "../support/pdf-volume";
import { api, cli, seedWorld } from "../support/teams-world";
import type { Person } from "../support/teams-world";

vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());
vi.mock("void/storage", async () => (await import("../support/storage")).voidStorageMock());
vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());
vi.mock("@/server/clerk-orgs", () => ({ memberClerkIds: async () => [] }));

afterEach(() => {
  vi.restoreAllMocks();
  useStore(null);
  useBackend(null);
});

const query = "What colour hard hat is worn by the dock worker at the end of the week?";
const harvest = "What shade of hand protection is used when gathering fruit in fall?";
const path = (q: string) => `/search?scope=drive&query=${encodeURIComponent(q)}`;

async function check(who: Person, q: string) {
  const result = await api(who, "GET", `/v1${path(q)}`);
  expect(result.status).toBe(200);
  expect((await cli(who, "search", q, "--in", "drive")).data).toEqual(result.data);
  const reply = await request("/mcp", {
    method: "POST",
    bearer: who.key,
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name: "search", arguments: { query: q, scope: "drive" } },
    }),
  });
  expect(
    ((await reply.json()) as { result: { structuredContent: unknown } }).result.structuredContent,
  ).toEqual(result.data);
  return result.data;
}

it("maps ranges back to the original and drops stale hits, even before the source catches up", async () => {
  const store = memoryStore();
  useStore(store);
  const backend = connectedBackend();
  const w = await seedWorld();
  const drive = (await api(w.ann, "POST", "/v1/drives", { name: "Test volumes" })).data.drive.id;
  const base = `/v1/drives/${drive}`;
  const grant = (
    await api(w.ann, "PUT", `${base}/grants`, {
      subjectType: "agent",
      subjectId: w.bob.id,
      role: "viewer",
    })
  ).data.grant.id;
  const bytes = volume();
  const sha = (data: Uint8Array) => createHash("sha256").update(data).digest("hex");
  const digest = "488b2c38bc299cf70fd82bd592d1101774612f15cccf5fb9e2cc53d6150fe123";
  expect(sha(bytes)).toBe(digest);
  useBackend(backend, [w.workspaceId]);
  const add = async (name: string, body: Uint8Array) => {
    const res = await request(`${base}/files?name=${name}`, {
      method: "POST",
      bearer: w.ann.key,
      body,
      headers: { "content-type": "application/pdf" },
    });
    return ((await res.json()) as { node: { id: string } }).node.id;
  };
  const id = await add("Test-large-text.pdf", bytes);
  const dense = await add("Test-dense.pdf", volume(true));
  const bucket = [...store.buckets.values()].find((b) => b.has(`nodes/${id}`))!;
  const run = () => runSearchSync({ now: backend.now });
  expect(bucket.size).toBe(2);
  await run();
  await backend.finish();
  await run();
  expect(bucket.size).toBe(17);
  expect(sha(bucket.get(`nodes/${id}`)!.bytes)).toBe(digest);
  const instance = (
    await db.select().from(searchIndexes).where(eq(searchIndexes.sourceId, drive))
  )[0]!.instance;
  const key = `pdf-text-v1/${id}/901-901.txt`;
  const text = new TextDecoder().decode(bucket.get(key)!.bytes).trim();
  expect(text).toContain("[[page 901]]\nThe harbour");
  const control = `pdf-text-v1/${dense}/201-300.txt`;
  const target = new TextDecoder()
    .decode(bucket.get(control)!.bytes)
    .split("\n\n")
    .find((t) => t.includes("zephyrquartz"))!;
  expect(target).toContain("[[page 251]]");
  const actor = (await actorForKey(`Bearer ${w.bob.key}`))!;
  const caller = {
    ...callerForActor(actor),
    actorType: "member" as const,
    actorId: "test-user",
    agentId: null,
    admin: true,
    readAll: true,
  };
  const consolePage = async (q: string) =>
    (
      await consoleSearch(new Request(`https://app.test/api${path(q)}`), {
        actor: { ...actor, agentId: "", userId: caller.actorId },
        caller,
      })
    ).json();
  const common = { instance, at: null, metadata: {} };
  // Replay the two development R2 matches, including the lower-scoring cross-match.
  const finalHit = { ...common, key, text, score: 0.5814274 };
  const middleHit = { ...common, key: control, text: target, score: 0.59390986 };
  vi.spyOn(backend, "search").mockImplementation(async (input) => {
    if (!input.instances.includes(instance)) return [];
    if (input.query === "zephyrquartz") return [{ ...middleHit, score: 1 }];
    if (input.query === "petrichor") return [{ ...finalHit, score: 1 }];
    if (input.query === harvest) return [middleHit, { ...finalHit, score: 0.4306664 }];
    return [
      { ...common, key: key.replace("901-901", "901-902"), text: "Unpublished", score: 1 },
      finalHit,
      { ...middleHit, score: 0.46728542 },
      { ...common, key: key.replace("901-901", "1-100"), text: "Low score", score: 0.41 },
    ];
  });
  for (const [term, file, passage, count] of [
    [query, id, "Page 901 · The harbour", 2],
    ["petrichor", id, "Page 901 · The harbour", 1],
    [harvest, dense, "Page 251 · Test cobalt", 2],
    ["zephyrquartz", dense, "Page 251 · Test cobalt", 1],
  ] as const) {
    const page = await check(w.bob, term);
    expect(page.results).toHaveLength(count);
    expect(page.results[0].snippet).toContain(passage);
    expect(page.results[0].link).toBe(`/items/file/${file}`);
    expect(page.results[0].url.endsWith(page.results[0].link)).toBe(true);
    expect(await consolePage(term)).toEqual(page);
    expect(await check(w.ann, term)).toEqual(page);
    expect((await check(w.cy, term)).results).toEqual([]);
  }
  const url = (await check(w.bob, query)).results[0].url;
  const resolve = (who: Person) =>
    api(who, "GET", `/v1/items/resolve?ref=${encodeURIComponent(url)}`);
  const opened = await resolve(w.bob);
  expect(opened.status).toBe(200);
  expect((await cli(w.bob, "items", "resolve", url)).data).toEqual(opened.data);
  await api(w.ann, "DELETE", `${base}/grants/${grant}`);
  expect((await check(w.bob, query)).results).toEqual([]);
  expect((await resolve(w.bob)).status).toBe(404);
  expect((await check(w.ann, query)).results).toHaveLength(2);
  // The signed-in person may still act through the owner until that last route closes.
  await db.update(agents).set({ status: "deactivated" }).where(eq(agents.id, w.ann.id));
  expect(await consolePage(query)).toMatchObject({ results: [] });
  await db.update(agents).set({ status: "active" }).where(eq(agents.id, w.ann.id));
  await db.delete(driveNodes).where(eq(driveNodes.id, id));
  expect((await check(w.ann, "petrichor")).results).toEqual([]);
  expect((await check(w.ann, query)).results).toMatchObject([{ ref: `file/${dense}` }]);
  expect((await resolve(w.ann)).status).toBe(404);
  expect(await consolePage("petrichor")).toMatchObject({ results: [] });
  await run();
  expect(bucket.has(key)).toBe(false);
  expect(bucket.has(control)).toBe(true);
  expect(await db.select().from(searchPdfs).where(eq(searchPdfs.nodeId, id))).toEqual([]);
}, 30_000);

it("never invents a page from an ambiguous or invalid marker", () => {
  const range = { first: 201, last: 300 };
  expect(pagePassage(range, "fragment", "question")).toBe("Pages 201–300 · fragment");
  expect(pagePassage(range, "[[page 800]]\nfragment", "question")).toBe("Pages 201–300 · fragment");
});

it("keeps partial writes private, retries once due and cleans orphaned text after a failed delete", async () => {
  const store = memoryStore();
  useStore(store);
  const backend = connectedBackend();
  const w = await seedWorld();
  useBackend(backend, [w.workspaceId]);
  const drive = (await api(w.ann, "POST", "/v1/drives", { name: "Test retry" })).data.drive.id;
  const res = await request(`/v1/drives/${drive}/files?name=Test-again.pdf`, {
    method: "POST",
    bearer: w.ann.key,
    body: volume(true),
  });
  const id = ((await res.json()) as { node: { id: string } }).node.id;
  const rows = () => db.select().from(searchPdfs).where(eq(searchPdfs.nodeId, id));
  const run = () => runSearchSync({ now: backend.now });
  const spy = vi.spyOn(console, "error").mockImplementation(() => {});
  const put = store.put;
  vi.spyOn(store, "put")
    .mockImplementationOnce(put)
    .mockRejectedValueOnce(new Error("Test unavailable"));
  await run();
  expect(await rows()).toMatchObject([{ status: "failed", attempts: 1 }]);
  const bucket = [...store.buckets.values()].find((b) => b.has(`nodes/${id}`))!;
  expect(bucket.size).toBe(2);
  const { verifiedSections } = await import("@/server/search/pdf-hits");
  const hit = {
    key: `pdf-text-v1/${id}/1-100.txt`,
    instance: "test",
    text: "fragment",
    score: 1,
    at: null,
    metadata: {},
  };
  expect((await verifiedSections(w.workspaceId, [hit])).size).toBe(0);
  await run();
  expect(store.put).toHaveBeenCalledTimes(2);
  backend.now += 16 * 60_000;
  await run();
  expect(await rows()).toMatchObject([{ status: "ready", attempts: 2 }]);
  expect(bucket.size).toBe(6);
  expect((await verifiedSections(w.workspaceId, [hit])).size).toBe(1);
  expect((await verifiedSections("ws_other", [hit])).size).toBe(0);
  await db.delete(driveNodes).where(eq(driveNodes.id, id));
  vi.spyOn(store, "remove").mockRejectedValueOnce(new Error("Test unavailable"));
  await run();
  expect((await verifiedSections(w.workspaceId, [hit])).size).toBe(0);
  expect(await rows()).toHaveLength(1);
  await run();
  expect(bucket.size).toBe(1);
  expect(await rows()).toEqual([]);
  expect(spy).toHaveBeenCalledTimes(2);
}, 30_000);
