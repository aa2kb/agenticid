/**
 * Connected sources : Cloudflare reads each drive's bucket and each D1 query with
 * its own sync jobs. These tests use a stand-in for that (backend/tests/support/connected-backend.ts) with the real database, search engine
 * and job, so permission checks, the lag between a change and a sync, and the three interfaces are exercised as in production.
 */
import { searchEvents, searchIndexes } from "@schema";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "void/db";

import { useStore as useDatabases } from "@/server/databases/store";
import { memoryStore, useStore as useDrive } from "@/server/drive/store";
import { actorForKey } from "@/server/keys/actor";
import { includesWorkspace, useBackend } from "@/server/search/backend";
import { consoleSearch } from "@/server/search/console";
import { CHECK_MS, RETRY_MS, runSearchSync } from "@/server/search/sync";
import { callerForActor } from "@/server/teams/caller";

import { request } from "../support/app";
import { testEnv } from "../support/clerk";
import { connectedBackend } from "../support/connected-backend";
import type { ConnectedDouble } from "../support/connected-backend";
import { memoryD1 } from "../support/memory-d1";
import { api, cli, seedWorld } from "../support/teams-world";
import type { Person } from "../support/teams-world";

vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());
vi.mock("void/storage", async () => (await import("../support/storage")).voidStorageMock());
vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());
vi.mock("@/server/clerk-orgs", () => ({ memberClerkIds: async () => [] }));

let backend: ConnectedDouble;
beforeEach(async () => {
  // The test database lives as long as the file: start each test with no index.
  await db.delete(searchIndexes);
  useDatabases(memoryD1());
  useDrive(memoryStore());
  backend = connectedBackend();
  useBackend(backend);
});
afterEach(() => vi.restoreAllMocks());

const find = (who: Person, query: string, extra = "") =>
  api(who, "GET", `/v1/search?query=${encodeURIComponent(query)}${extra}`);
const titles = (out: { data: { results: { title: string }[] } }) =>
  out.data.results.map((r) => r.title).sort();
const indexes = () => db.select().from(searchIndexes);
const privateDrive = async (who: Person) =>
  ((await api(who, "GET", "/v1/drives")).data.drives as { id: string; kind: string }[]).find(
    (d) => d.kind === "private",
  )!.id;
const upload = async (who: Person, driveId: string, name: string, text: string) => {
  const r = await request(`/v1/drives/${driveId}/files?name=${encodeURIComponent(name)}`, {
    bearer: who.key,
    method: "POST",
    body: text,
    headers: { "content-type": "text/plain" },
  });
  return ((await r.json()) as { node: { id: string } }).node.id;
};
const list = async (who: Person) =>
  (await api(who, "POST", "/v1/tasks/lists", { name: "Launch" })).data.list.id as string;
const database = async (who: Person, name: string) => {
  const id = (await api(who, "POST", "/v1/databases", { name })).data.database.id as string;
  await api(who, "POST", `/v1/databases/${id}/tables`, {
    key: "requests",
    fields: [{ name: "title", type: "short_text" }],
  });
  return id;
};
const addRow = async (who: Person, id: string, data: Record<string, unknown>) =>
  (await api(who, "POST", `/v1/databases/${id}/tables/requests/rows`, { data })).data.row as {
    id: string;
    version: number;
  };
const run = () => runSearchSync({ now: backend.now });
/** Creates the waiting instances, completes their first sync and lets the job see it. */
const firstSync = async () => {
  await run();
  await backend.finish();
  await run();
};

it("serves the ready records index during maintenance without writing usage or changing the registry", async () => {
  const w = await seedWorld();
  const title = "Quarterly invoice review";
  await api(w.ann, "POST", "/v1/tasks", { list: await list(w.ann), title });
  await find(w.ann, "invoice");
  await firstSync();
  const registry = await indexes();
  const events = () => db.select().from(searchEvents);
  const original = await events();
  const state = testEnv as typeof testEnv & { CUTOVER_READ_ONLY?: string };
  state.CUTOVER_READ_ONLY = "on";
  try {
    expect(titles(await find(w.ann, "invoice"))).toEqual([title]);
    expect(backend.searched.length).toBeGreaterThan(0);
    expect(await indexes()).toEqual(registry);
    expect(await events()).toEqual(original);
  } finally {
    delete state.CUTOVER_READ_ONLY;
  }
  await find(w.ann, "invoice");
  expect(await events()).toHaveLength(original.length + 1);
});

describe("a new source", () => {
  it("is created and synced by the job, never by a request, and the built-in matcher answers until the first sync completed", async () => {
    const w = await seedWorld();
    await api(w.ann, "POST", "/v1/tasks", {
      list: await list(w.ann),
      title: "Quarterly invoice review",
    });
    await upload(w.ann, await privateDrive(w.ann), "terms.txt", "invoice payment terms");
    expect(titles(await find(w.ann, "invoice"))).toEqual(["Quarterly invoice review", "terms.txt"]);
    expect(backend.specs.size).toBe(0);
    expect(backend.searched).toEqual([]);

    expect(await run()).toMatchObject({ enabled: true, created: 2 });
    expect([...backend.specs.values()].map((s) => s.kind).sort()).toEqual(["drive", "records"]);
    expect((await indexes()).every((i) => i.status === "building")).toBe(true);
    expect(titles(await find(w.ann, "invoice"))).toEqual(["Quarterly invoice review", "terms.txt"]);
    expect(backend.searched).toEqual([]);

    await backend.finish();
    expect(await run()).toMatchObject({ ready: 2 });
    expect(titles(await find(w.ann, "invoice"))).toEqual(["Quarterly invoice review", "terms.txt"]);
    expect(backend.searched.length).toBeGreaterThan(0);
  });

  it("finds a drive file by its name, which a bucket source does not index, only for someone who may open the drive", async () => {
    const w = await seedWorld();
    await upload(w.ann, await privateDrive(w.ann), "harbour-tariff.txt", "fees per metre");
    await find(w.ann, "harbour");
    await firstSync();
    expect(titles(await find(w.ann, "harbour tariff"))).toEqual(["harbour-tariff.txt"]);
    expect((await find(w.cy, "harbour tariff")).data.results).toEqual([]);
  });

  it("gets a new instance when its index was made another way, so an instance documents were uploaded to is never used", async () => {
    const w = await seedWorld();
    await api(w.ann, "POST", "/v1/tasks", { list: await list(w.ann), title: "Old pilot" });
    await find(w.ann, "pilot");
    await db
      .update(searchIndexes)
      .set({ signature: "push-records-v1", instance: "ix-uploaded-to", status: "ready" });
    await find(w.ann, "pilot");
    const [row] = await indexes();
    expect(row!.signature).toBe("src-records-v1");
    expect(row!.instance).not.toBe("ix-uploaded-to");
  });

  it("keeps a table's instance and gives it the new query when the table gets another text column", async () => {
    const w = await seedWorld();
    const id = await database(w.ann, "Orders");
    await addRow(w.ann, id, { title__text: "Freight" });
    await find(w.ann, "freight", `&scope=table/${id}/requests`);
    await firstSync();
    const before = (await indexes()).find((i) => i.kind === "table")!;
    await api(w.ann, "POST", `/v1/databases/${id}/tables/requests/fields`, {
      name: "note",
      type: "long_text",
    });
    await find(w.ann, "freight", `&scope=table/${id}/requests`);
    const after = (await indexes()).find((i) => i.kind === "table")!;
    expect(after.instance).toBe(before.instance);
    expect(after.signature).not.toBe(before.signature);
    expect(after.status).toBe("pending");
    await firstSync();
    const spec = backend.specs.get(after.instance)!;
    expect(spec.kind === "table" && spec.columns.length).toBe(2);
  });
});

describe("failures and retries", () => {
  it("retries a refused creation later and keeps answering meanwhile", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const w = await seedWorld();
    await api(w.ann, "POST", "/v1/tasks", { list: await list(w.ann), title: "Harbour permit" });
    await find(w.ann, "harbour");
    backend.refuse = "query returns no rows";
    await run();
    expect(await indexes()).toMatchObject([
      { status: "pending", lastError: "query returns no rows" },
    ]);
    backend.refuse = null;
    backend.now += 60_000;
    await run();
    expect(backend.specs.size).toBe(0);
    expect(titles(await find(w.ann, "harbour"))).toEqual(["Harbour permit"]);
    backend.now += RETRY_MS;
    await firstSync();
    expect(await indexes()).toMatchObject([{ status: "ready", lastError: "" }]);
  });

  it("records a failed sync job, asks for another one later, and reports items that could not be indexed", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const w = await seedWorld();
    await api(w.ann, "POST", "/v1/tasks", { list: await list(w.ann), title: "Harbour permit" });
    await find(w.ann, "harbour");
    await run();
    await backend.finish({ endReason: "d1_invalid_query" });
    await run();
    expect(await indexes()).toMatchObject([
      { status: "building", lastError: "sync failed: d1_invalid_query" },
    ]);
    expect(titles(await find(w.ann, "harbour"))).toEqual(["Harbour permit"]);
    expect(backend.searched).toEqual([]);
    backend.now += RETRY_MS;
    expect(await run()).toMatchObject({ synced: 1 });
    await backend.finish({ failedItems: 2 });
    await run();
    expect(await indexes()).toMatchObject([
      { status: "ready", lastError: "2 items could not be indexed" },
    ]);

    backend.now += CHECK_MS;
    await backend.scheduled();
    await run();
    expect(await indexes()).toMatchObject([{ status: "ready", lastError: "" }]);
  });
});

describe("a source that changed since the last sync", () => {
  it("never shows removed text or a deleted item, and finds new text after the next sync", async () => {
    const w = await seedWorld();
    const l = await list(w.ann);
    const task = (
      await api(w.ann, "POST", "/v1/tasks", {
        list: l,
        title: "Supplier call",
        notes: "The password is hunter2",
      })
    ).data.task.id as string;
    const id = await database(w.ann, "Orders");
    const row = await addRow(w.ann, id, { title__text: "Freight dispute" });
    await find(w.ann, "hunter2");
    await find(w.ann, "freight", `&scope=table/${id}/requests`);
    await firstSync();
    expect(titles(await find(w.ann, "hunter2"))).toEqual(["Supplier call"]);

    await api(w.ann, "PATCH", `/v1/tasks/${task}`, { notes: "Moved to the vault" });
    await api(w.ann, "PATCH", `/v1/databases/${id}/tables/requests/rows/${row.id}`, {
      data: { title__text: "Customs delay" },
      version: row.version,
    });
    expect((await find(w.ann, "hunter2")).data.results).toEqual([]);
    expect((await find(w.ann, "freight", `&scope=table/${id}/requests`)).data.results).toEqual([]);
    expect(JSON.stringify((await find(w.ann, "supplier")).data)).not.toContain("hunter2");

    await backend.scheduled();
    expect(titles(await find(w.ann, "vault"))).toEqual(["Supplier call"]);
    expect(titles(await find(w.ann, "customs", `&scope=table/${id}/requests`))).toEqual([
      "Customs delay",
    ]);

    await api(w.ann, "DELETE", `/v1/tasks/${task}`);
    expect((await find(w.ann, "vault")).data.results).toEqual([]);
  });

  it("hides a stale semantic result even when no query word occurs in the old passage", async () => {
    const w = await seedWorld();
    const task = (
      await api(w.ann, "POST", "/v1/tasks", {
        list: await list(w.ann),
        title: "Train operators",
        notes: "Material handling",
      })
    ).data.task.id as string;
    await find(w.ann, "operators");
    await firstSync();
    const hits = await backend.search({
      instances: [...backend.specs.keys()],
      query: "operators",
      limit: 5,
    });
    vi.spyOn(backend, "search").mockResolvedValue(hits);
    expect(titles(await find(w.ann, "forklift certificate"))).toEqual(["Train operators"]);
    // Keep the old version distinct even on clocks with millisecond resolution.
    hits[0]!.at = hits[0]!.at! - 1;
    await api(w.ann, "PATCH", `/v1/tasks/${task}`, { notes: "Completely unrelated" });
    expect(titles(await find(w.ann, "forklift certificate"))).toEqual([]);
  });

  it("drops a revoked grant on the next query for that identity and keeps it for the other", async () => {
    const w = await seedWorld();
    const shared = (await api(w.ann, "POST", "/v1/drives", { name: "Legal" })).data.drive
      .id as string;
    await upload(w.ann, shared, "contract.txt", "Renewal terms for the lease");
    const grant = (
      await api(w.ann, "PUT", `/v1/drives/${shared}/grants`, {
        subjectType: "agent",
        subjectId: w.bob.id,
        role: "viewer",
      })
    ).data.grant.id as string;
    await find(w.ann, "lease");
    await firstSync();
    expect(titles(await find(w.bob, "lease", "&scope=drive"))).toEqual(["contract.txt"]);
    await api(w.ann, "DELETE", `/v1/drives/${shared}/grants/${grant}`);
    expect((await find(w.bob, "lease")).data.results).toEqual([]);
    expect(titles(await find(w.ann, "lease"))).toEqual(["contract.txt"]);
  });
});

describe("API, CLI and MCP with connected sources", () => {
  it("answer the same data and the same refusals", async () => {
    const w = await seedWorld();
    await api(w.ann, "POST", "/v1/tasks", { list: await list(w.ann), title: "Budget review" });
    await find(w.ann, "budget");
    await firstSync();
    const viaMcp = async (who: Person) => {
      const reply = await request("/mcp", {
        method: "POST",
        bearer: who.key,
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: { name: "search", arguments: { query: "budget", scope: "tasks" } },
        }),
        headers: { "content-type": "application/json" },
      });
      return ((await reply.json()) as { result: { structuredContent: unknown } }).result
        .structuredContent;
    };
    const viaApi = await api(w.ann, "GET", "/v1/search?query=budget&scope=tasks");
    expect(titles(viaApi)).toEqual(["Budget review"]);
    expect((await cli(w.ann, "search", "budget", "--in", "tasks")).data).toEqual(viaApi.data);
    expect(await viaMcp(w.ann)).toEqual(viaApi.data);
    const other = await api(w.cy, "GET", "/v1/search?query=budget&scope=tasks");
    expect(other.data.results).toEqual([]);
    expect((await cli(w.cy, "search", "budget", "--in", "tasks")).data).toEqual(other.data);
    expect(await viaMcp(w.cy)).toEqual(other.data);
  });
});

describe("connected search scope (AI_SEARCH_WORKSPACES)", () => {
  it("requires a standalone opt-in for all workspaces and can return to a single workspace or none", () => {
    for (const setting of [undefined, "", "ALL", "*", "all,ws_a", "ws_a,ws_b", " all "]) {
      expect(includesWorkspace(setting, "ws_a")).toBe(false);
    }
    expect(includesWorkspace("all", "ws_a")).toBe(true);
    expect(includesWorkspace("all", "ws_b")).toBe(true);
    expect(includesWorkspace("all", "")).toBe(false);
    expect(includesWorkspace("ws_a", "ws_a")).toBe(true);
    expect(includesWorkspace("ws_a", "ws_b")).toBe(false);
  });

  it("uses Cloudflare only for the listed workspace", async () => {
    const pilot = await seedWorld();
    const other = await seedWorld();
    useBackend(backend, [pilot.workspaceId]);
    for (const w of [pilot, other]) {
      await api(w.ann, "POST", "/v1/tasks", { list: await list(w.ann), title: "Kestrel task" });
    }
    await find(pilot.ann, "kestrel");
    await find(other.ann, "kestrel");
    await firstSync();
    expect(titles(await find(other.ann, "kestrel"))).toEqual(["Kestrel task"]);
    expect([...backend.specs.values()].map((s) => s.workspaceId)).toEqual([pilot.workspaceId]);
  });

  it("stops the sync of a workspace taken off the list, and gives it a new instance when it returns", async () => {
    const w = await seedWorld();
    useBackend(backend, [w.workspaceId]);
    await api(w.ann, "POST", "/v1/tasks", { list: await list(w.ann), title: "Plover task" });
    await find(w.ann, "plover");
    await firstSync();
    const [first] = await indexes();

    useBackend(backend, []);
    backend.searched.length = 0;
    expect(titles(await find(w.ann, "plover"))).toEqual(["Plover task"]);
    expect(backend.searched).toEqual([]);
    expect(await run()).toMatchObject({ stopped: 1 });
    expect([...backend.paused]).toEqual([first!.instance]);
    expect(titles(await find(w.ann, "plover"))).toEqual(["Plover task"]);

    useBackend(backend, [w.workspaceId]);
    expect(titles(await find(w.ann, "plover"))).toEqual(["Plover task"]);
    expect((await indexes())[0]!.instance).not.toBe(first!.instance);
  });
});

// Top hits from a real R2 source sync in the development namespace, 16 Dec 2026.
// Replay just the synthetic passages, substituting the local Drive's object IDs.
const pdfCases = [
  [
    "How much vacation do employees earn?",
    "nodes/fn_leaverules",
    0.5417772,
    "<!-- page 1 -->\nTime off\n\nStaff accrue two and a half days of paid leave for each completed month of servi ce. Unused days carry into the first quarter of the next year.",
  ],
  [
    "When does the truck insurance policy expire?",
    "nodes/fn_vancover",
    0.48731148,
    "<!-- page 1 -->\n## Fleet note\n\nCover for the delivery van lapses on 30 June.\n\nThe broker must receive the signed renewal form ten working days before that dat e.",
  ],
  [
    "What is the minimum length of a password?",
    "nodes/fn_signinsecrets",
    0.6611787,
    "<!-- page 1 -->\n## Account safety\n\nSecrets used to sign in must contain at least fourteen characters. They are changed only after a suspected leak.",
  ],
  [
    "Deadline for a customer refund?",
    "nodes/fn_returns",
    0.55350965,
    "<!-- page 1 -->\n## Shop terms\n\nBuyers may send back unopened goods within forty days. The money goes back to the card used for the purchase.",
  ],
  [
    "Where is the emergency meeting point?",
    "nodes/fn_alarmplan",
    0.4431561,
    "<!-- page 1 -->\n## Building safety\n\nWhen the siren sounds, leave by the east stairwell. Gather beside the bicycle shed and wait for the warden.",
  ],
  [
    "Scheduled downtime for maintenance",
    "nodes/fn_patchwindow",
    0.61166126,
    "<!-- page 1 -->\n## Systems note\n\nThe database is patched on the second Sunday of every month from 02:00 to 04:00. The customer portal cannot be reached during that time.",
  ],
  [
    "What is my food allowance while travelling?",
    "nodes/fn_tripmealsscan",
    0.5651874,
    "<!-- page 1 -->\n## Business trips\n\nMeals on abusiness trip are paid back up to 180 dirhams per day when a receipt isattached.",
  ],
] as const;

it("returns the seven connected PDF passages and permanent links through each interface and respects withdrawal", async () => {
  const w = await seedWorld();
  const drive = (await api(w.ann, "POST", "/v1/drives", { name: "Test manuals" })).data.drive
    .id as string;
  const grant = (
    await api(w.ann, "PUT", `/v1/drives/${drive}/grants`, {
      subjectType: "agent",
      subjectId: w.bob.id,
      role: "viewer",
    })
  ).data.grant.id as string;
  const ids = new Map<string, string>();
  for (const [q, key] of pdfCases) {
    ids.set(q, await upload(w.ann, drive, `${key.split("/")[1]}.pdf`, "Test"));
  }
  await firstSync();
  const instance = (await indexes()).find((i) => i.sourceId === drive)!.instance;
  vi.spyOn(backend, "search").mockImplementation(async (input) => {
    const hit = pdfCases.find(([q]) => q === input.query);
    if (!hit || !input.instances.includes(instance)) return [];
    return [
      {
        instance,
        key: `nodes/${ids.get(input.query)}`,
        score: hit[2],
        text: hit[3],
        at: null,
        metadata: {},
      },
    ];
  });
  const actor = (await actorForKey(`Bearer ${w.ann.key}`))!;
  const caller = {
    ...callerForActor(actor),
    actorType: "member" as const,
    actorId: "test-user",
    agentId: null,
    admin: true,
    readAll: true,
  };
  const check = async (who: Person, query: string) => {
    const result = (await find(who, query, "&scope=drive")).data;
    expect((await cli(who, "search", query, "--in", "drive")).data).toEqual(result);
    const reply = await request("/mcp", {
      method: "POST",
      bearer: who.key,
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "search", arguments: { query, scope: "drive" } },
      }),
      headers: { "content-type": "application/json" },
    });
    expect(
      ((await reply.json()) as { result: { structuredContent: unknown } }).result.structuredContent,
    ).toEqual(result);
    return result;
  };
  for (const [q, , , passage] of pdfCases) {
    const result = await check(w.bob, q);
    expect(result.results).toHaveLength(1);
    const hit = result.results[0];
    expect(hit.ref).toBe(`file/${ids.get(q)}`);
    expect(hit.url).toContain(ids.get(q));
    expect(hit.snippet).toContain(passage.trim().split("\n").at(-1)!.slice(0, 24));
    expect(hit.snippet).not.toContain("<!--");
    const res = await consoleSearch(
      new Request(`https://app.test/api/search?scope=drive&query=${encodeURIComponent(q)}`),
      { actor: { ...actor, userId: caller.actorId }, caller },
    );
    expect(await res.json()).toEqual(result);
  }
  await api(w.ann, "DELETE", `/v1/drives/${drive}/grants/${grant}`);
  expect((await check(w.bob, pdfCases[6][0])).results).toEqual([]);
  expect((await check(w.ann, pdfCases[6][0])).results).toHaveLength(1);
});

it("requires literal evidence for standalone numbers and codes across search clients", async () => {
  const w = await seedWorld();
  const drive = await privateDrive(w.ann);
  const file = await upload(w.ann, drive, "Receipt-48153.txt", "Delivery tracking ABC19375");
  const dbId = await database(w.ann, "Orders");
  const row = await addRow(w.ann, dbId, { title__text: "Test River Wren 812549" });
  await find(w.ann, "wren");
  await firstSync();

  // Simulate hybrid retrieval returning the nearest neighbours even on a miss.
  // A stronger unrelated chunk must not hide a real match from the same file.
  const search = backend.search.bind(backend);
  vi.spyOn(backend, "search").mockImplementation(async (input) => {
    const hits = await search({ ...input, query: "ann wren tracking" });
    return hits.flatMap((hit) =>
      hit.key === `nodes/${file}`
        ? [
            { ...hit, text: "Delivery schedule", score: 0.75 },
            { ...hit, score: 0.45 },
          ]
        : [hit],
    );
  });
  const actor = (await actorForKey(`Bearer ${w.ann.key}`))!;
  const caller = {
    ...callerForActor(actor),
    actorType: "member" as const,
    actorId: "test-user",
    agentId: null,
    admin: true,
    readAll: true,
  };
  for (const query of ["8372019490268416372", "zzunmatched7819"]) {
    const apiPage = await find(w.ann, query);
    expect(apiPage.status).toBe(200);
    expect(apiPage.data).toMatchObject({ query, scope: { value: "all" }, results: [], next: null });
    expect((await cli(w.ann, "search", query)).data).toEqual(apiPage.data);
    const res = await consoleSearch(new Request(`https://app.test/api/search?query=${query}`), {
      actor: { ...actor, userId: caller.actorId },
      caller,
    });
    expect(await res.json()).toEqual(apiPage.data);
  }
  const rowRef = `row/${dbId}/requests/${row.id}`;
  expect((await find(w.ann, "in:drive abc19375")).data.results).toMatchObject([
    { ref: `file/${file}` },
  ]);
  expect((await find(w.ann, "in:databases abc19375")).data.results).toEqual([]);
  expect((await find(w.ann, "Which parcel arrived in 2025?")).data.results).toContainEqual(
    expect.objectContaining({ ref: `file/${file}` }),
  );
  expect((await find(w.ann, "812549")).data.results).toMatchObject([{ ref: rowRef }]);
  expect((await find(w.ann, "abc19375")).data.results).toMatchObject([
    { ref: `file/${file}`, snippet: "Delivery tracking ABC19375" },
  ]);
  expect((await find(w.ann, "48153")).data.results).toMatchObject([{ ref: `file/${file}` }]);
  expect((await find(w.ann, "Test River Wren")).data.results).toContainEqual(
    expect.objectContaining({ ref: rowRef }),
  );
});

it("reads a table once per hit group and renews the catalog interval after an unchanged check", async () => {
  const store = memoryD1();
  const queries = vi.spyOn(store, "batch");
  useDatabases(store);
  const w = await seedWorld();
  const id = await database(w.ann, "Shipping");
  const expected = ["Freight east", "Freight north", "Freight west"];
  for (const title of expected) await addRow(w.ann, id, { title__text: title });
  const search = () => find(w.ann, "freight", "&scope=databases");
  await search();
  await firstSync();
  queries.mockClear();
  expect(titles(await search())).toEqual(expected);
  expect(queries.mock.calls.map(([, sql]) => sql.length)).toEqual([3, 1]);

  await db.update(searchIndexes).set({ updatedAt: new Date(0) });
  queries.mockClear();
  await find(w.ann, "nomatches", "&scope=databases");
  await find(w.ann, "nomatches", "&scope=databases");
  expect(queries).toHaveBeenCalledTimes(1);
  await api(w.ann, "POST", `/v1/databases/${id}/tables/requests/fields`, {
    name: "note",
    type: "long_text",
  });
  queries.mockClear();
  await find(w.ann, "nomatches", "&scope=databases");
  expect(queries.mock.calls.some(([, statements]) => statements.length === 3)).toBe(true);
});

it("rechecks the grant after retrieval before reading a group of customer rows", async () => {
  const store = memoryD1();
  const queries = vi.spyOn(store, "batch");
  useDatabases(store);
  const w = await seedWorld();
  const id = await database(w.ann, "Shipping");
  for (const title of ["Freight east", "Freight west"]) {
    await addRow(w.ann, id, { title__text: title });
  }
  const grant = await api(w.ann, "POST", `/v1/databases/${id}/grants`, {
    subjectType: "agent",
    subjectId: w.bob.id,
    role: "viewer",
  });
  const search = () => find(w.bob, "freight", "&scope=databases");
  await search();
  await firstSync();
  expect(titles(await search())).toEqual(["Freight east", "Freight west"]);
  const original = backend.search.bind(backend);
  backend.search = async (input) => {
    const hits = await original(input);
    if (input.instances.some((instance) => backend.specs.get(instance)?.kind === "table")) {
      const revoke = await api(
        w.ann,
        "DELETE",
        `/v1/databases/${id}/grants/${grant.data.grant.id}`,
      );
      expect(revoke.status).toBeLessThan(300);
      queries.mockClear();
    }
    return hits;
  };
  expect(titles(await search())).toEqual([]);
  expect(queries).not.toHaveBeenCalled();
});

it("keeps only phase durations in the console search log and keeps stale semantic rows out", async () => {
  const w = await seedWorld();
  const id = await database(w.ann, "Shipping");
  const row = await addRow(w.ann, id, { title__text: "Freight east" });
  await find(w.ann, "freight");
  await firstSync();
  const instance = (await indexes()).find((i) => i.kind === "table")!.instance;
  const original = backend.search.bind(backend);
  const hits = await original({ instances: [instance], query: "freight", limit: 10 });
  expect(hits).toHaveLength(1);
  backend.search = async (input) => (input.instances.includes(instance) ? hits : []);
  const actor = (await actorForKey(`Bearer ${w.ann.key}`))!;
  const caller = {
    ...callerForActor(actor),
    actorType: "member" as const,
    actorId: "test-user",
    agentId: null,
    admin: true,
    readAll: true,
  };
  const search = () =>
    consoleSearch(new Request("https://app.test/api/search?query=cargo"), {
      actor: { ...actor, userId: caller.actorId },
      caller,
    });
  const log = vi.spyOn(console, "info").mockImplementation(() => {});
  expect(await (await search()).json()).toMatchObject({ results: [{ title: "Freight east" }] });
  const duration = expect.any(Number);
  expect(log.mock.calls).toEqual([
    [
      {
        event: "search_timing",
        prepareMs: duration,
        retrieveMs: duration,
        aiMs: duration,
        verifyMs: duration,
        auditMs: duration,
      },
    ],
  ]);
  await api(w.ann, "PATCH", `/v1/databases/${id}/tables/requests/rows/${row.id}`, {
    data: { title__text: "Replacement" },
    version: row.version,
  });
  expect(await (await search()).json()).toMatchObject({ results: [] });
});
