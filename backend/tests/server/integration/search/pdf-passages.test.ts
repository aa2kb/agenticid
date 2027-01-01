import { agents, driveNodes, searchIndexes, searchPdfs } from "@schema";
import { afterEach, expect, it, vi } from "vitest";
import { db, eq } from "void/db";

import { actorForKey } from "@/server/keys/actor";
import { consoleSearch } from "@/server/search/console";
import { pagePassage } from "@/server/search/page-passage";
import { callerForActor } from "@/server/teams/caller";

import { request } from "../../../support/app";
import { searchOutput } from "../../../support/search-output";
import { installDrive, installSearch } from "../../../support/stores";
import { api, cli } from "../../../support/teams-world";
import type { Person, World } from "../../../support/teams-world";
import { seedVolumes } from "./pdf-volumes";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/storage", async () => (await import("../../../support/storage")).voidStorageMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());
vi.mock("@/server/clerk-orgs", () => ({ memberClerkIds: async () => [] }));

afterEach(() => {
  vi.restoreAllMocks();
  installDrive(null);
  installSearch(null);
});

const query = "What colour hard hat is worn by the dock worker at the end of the week?";
const harvest = "What shade of hand protection is used when gathering fruit in fall?";
const path = (question: string): string =>
  `/search?scope=drive&query=${encodeURIComponent(question)}`;

async function checkInterfaces(
  who: Person,
  question: string,
): Promise<ReturnType<typeof searchOutput.page>> {
  const result = await api(who, "GET", `/v1${path(question)}`);
  expect(result.status).toBe(200);
  expect((await cli(who, "search", question, "--in", "drive")).data).toEqual(result.data);
  const reply = await request("/mcp", {
    method: "POST",
    bearer: who.key,
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name: "search", arguments: { query: question, scope: "drive" } },
    }),
  });
  expect(searchOutput.mcpResult(await reply.json()).structuredContent).toEqual(result.data);
  return searchOutput.page(result.data);
}

async function replayPassages({
  drive,
  id,
  dense,
  bucket,
  backend,
}: Awaited<ReturnType<typeof seedVolumes>>): Promise<{ key: string; control: string }> {
  const instance = searchOutput.required(
    (await db.select().from(searchIndexes).where(eq(searchIndexes.sourceId, drive)))[0],
  ).instance;
  const key = `pdf-text-v1/${id}/901-901.txt`;
  const text = new TextDecoder().decode(searchOutput.required(bucket.get(key)).bytes).trim();
  expect(text).toContain("[[page 901]]\nThe harbour");
  const control = `pdf-text-v1/${dense}/201-300.txt`;
  const target = searchOutput.required(
    new TextDecoder()
      .decode(searchOutput.required(bucket.get(control)).bytes)
      .split("\n\n")
      .find((t) => t.includes("zephyrquartz")),
  );
  expect(target).toContain("[[page 251]]");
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
  return { key, control };
}
async function consoleReader(workspace: World): Promise<(question: string) => Promise<unknown>> {
  const actor = searchOutput.required(await actorForKey(`Bearer ${workspace.bob.key}`));
  const caller = {
    ...callerForActor(actor),
    actorType: "member" as const,
    actorId: "test-user",
    agentId: null,
    admin: true,
    readAll: true,
  };
  const consolePage = async (question: string): Promise<unknown> =>
    (
      await consoleSearch(new Request(`https://app.test/api${path(question)}`), {
        actor: { ...actor, agentId: "", userId: caller.actorId },
        caller,
      })
    ).json();
  return consolePage;
}
it("maps ranges back to the original and drops stale hits, even before the source catches up", async () => {
  const volumes = await seedVolumes();
  const { workspace, id, dense, bucket, syncSearch, base, grant } = volumes;
  const { key, control } = await replayPassages(volumes);
  const consolePage = await consoleReader(workspace);
  for (const [term, file, passage, count] of [
    [query, id, "Page 901 · The harbour", 2],
    ["petrichor", id, "Page 901 · The harbour", 1],
    [harvest, dense, "Page 251 · Test cobalt", 2],
    ["zephyrquartz", dense, "Page 251 · Test cobalt", 1],
  ] as const) {
    const page = await checkInterfaces(workspace.bob, term);
    expect(page.results).toHaveLength(count);
    const firstHit = searchOutput.required(page.results[0]);
    expect(firstHit.snippet).toContain(passage);
    expect(firstHit.link).toBe(`/items/file/${file}`);
    expect(firstHit.url.endsWith(firstHit.link)).toBe(true);
    expect(await consolePage(term)).toEqual(page);
    expect(await checkInterfaces(workspace.ann, term)).toEqual(page);
    expect((await checkInterfaces(workspace.cy, term)).results).toEqual([]);
  }
  const url = searchOutput.required((await checkInterfaces(workspace.bob, query)).results[0]).url;
  const resolve = (who: Person): ReturnType<typeof api> =>
    api(who, "GET", `/v1/items/resolve?ref=${encodeURIComponent(url)}`);
  const opened = await resolve(workspace.bob);
  expect(opened.status).toBe(200);
  expect((await cli(workspace.bob, "items", "resolve", url)).data).toEqual(opened.data);
  await api(workspace.ann, "DELETE", `${base}/grants/${grant}`);
  expect((await checkInterfaces(workspace.bob, query)).results).toEqual([]);
  expect((await resolve(workspace.bob)).status).toBe(404);
  expect((await checkInterfaces(workspace.ann, query)).results).toHaveLength(2);
  // The signed-in person may still act through the owner until that last route closes.
  await db.update(agents).set({ status: "deactivated" }).where(eq(agents.id, workspace.ann.id));
  expect(await consolePage(query)).toMatchObject({ results: [] });
  await db.update(agents).set({ status: "active" }).where(eq(agents.id, workspace.ann.id));
  await db.delete(driveNodes).where(eq(driveNodes.id, id));
  expect((await checkInterfaces(workspace.ann, "petrichor")).results).toEqual([]);
  expect((await checkInterfaces(workspace.ann, query)).results).toMatchObject([
    { ref: `file/${dense}` },
  ]);
  expect((await resolve(workspace.ann)).status).toBe(404);
  expect(await consolePage("petrichor")).toMatchObject({ results: [] });
  await syncSearch();
  expect(bucket.has(key)).toBe(false);
  expect(bucket.has(control)).toBe(true);
  expect(await db.select().from(searchPdfs).where(eq(searchPdfs.nodeId, id))).toEqual([]);
}, 30_000);

it("never invents a page from an ambiguous or invalid marker", () => {
  const range = { first: 201, last: 300 };
  expect(pagePassage(range, "fragment", "question")).toBe("Pages 201–300 · fragment");
  expect(pagePassage(range, "[[page 800]]\nfragment", "question")).toBe("Pages 201–300 · fragment");
});
