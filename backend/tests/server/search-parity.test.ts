/**
 * Workspace search through every interface (issue #195): the public API, the `agenticid search` command and the MCP `search` tool
 * answer the same data for the same agent, and refuse the same things (a location the agent may not open, a bad cursor, an empty
 * query). The console route is the same service for the signed-in person. The Cloudflare backend is exercised through a fake
 * namespace binding: batches of at most 10 instances, the answer mapped to permanent refs, errors as a clean 503.
 */
import { searchEvents } from "@schema";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, eq } from "void/db";

import { useStore as useDatabases } from "@/server/databases/store";
import { memoryStore, useStore as useDrive } from "@/server/drive/store";
import { useBackend } from "@/server/search/backend";
import { cloudflareBackend, SYNC_INTERVAL_SECONDS } from "@/server/search/cloudflare";
import type { AiSearchBinding } from "@/server/search/cloudflare";
import { collectLocal } from "@/server/search/collect";
import { consoleSearch } from "@/server/search/console";
import { localBackend } from "@/server/search/local";
import { runSearchSync } from "@/server/search/sync";

import { request } from "../support/app";
import { memoryD1 } from "../support/memory-d1";
import { api, cli, seedWorld } from "../support/teams-world";
import type { Person } from "../support/teams-world";

vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());
vi.mock("void/storage", async () => (await import("../support/storage")).voidStorageMock());
vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());
vi.mock("@/server/clerk-orgs", () => ({ memberClerkIds: async () => [] }));

beforeEach(() => {
  useDatabases(memoryD1());
  useDrive(memoryStore());
  useBackend(localBackend(collectLocal, 0));
});

let n = 0;
async function mcp(who: Person, args: unknown) {
  const r = await request("/mcp", {
    method: "POST",
    bearer: who.key,
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: ++n,
      method: "tools/call",
      params: { name: "search", arguments: args },
    }),
    headers: { "content-type": "application/json" },
  });
  const body = (await r.json()) as {
    result: { isError?: boolean; structuredContent?: any; content: { text: string }[] };
  };
  return body.result;
}
const upload = async (who: Person, driveId: string, name: string, text: string) =>
  (
    (await (
      await request(`/v1/drives/${driveId}/files?name=${encodeURIComponent(name)}`, {
        bearer: who.key,
        method: "POST",
        body: text,
        headers: { "content-type": "text/plain" },
      })
    ).json()) as { node: { id: string } }
  ).node.id;

async function seeded() {
  const w = await seedWorld();
  const list = (await api(w.ann, "POST", "/v1/tasks/lists", { name: "Launch" })).data.list
    .id as string;
  for (let i = 0; i < 4; i++) {
    await api(w.ann, "POST", "/v1/tasks", { list, title: `Review budget ${i}` });
  }
  const drive = (
    (await api(w.ann, "GET", "/v1/drives")).data.drives as { id: string; kind: string }[]
  ).find((d) => d.kind === "private")!.id;
  await upload(w.ann, drive, "budget.txt", "The budget for the launch");
  return { w, list, drive };
}

describe("search: API, CLI and MCP", () => {
  it("answer the same data, page by page, with the same flags and inputs", async () => {
    const { w } = await seeded();
    const viaApi = await api(w.ann, "GET", "/v1/search?query=budget&scope=tasks&limit=2");
    const viaCli = await cli(w.ann, "search", "budget", "--in", "tasks", "--limit", "2");
    const viaMcp = await mcp(w.ann, { query: "budget", scope: "tasks", limit: 2 });
    expect(viaApi.status).toBe(200);
    expect(viaApi.data.results).toHaveLength(2);
    expect(viaCli.ok).toBe(true);
    expect(viaCli.data).toEqual(viaApi.data);
    expect(viaMcp.structuredContent).toEqual(viaApi.data);

    const next = viaApi.data.next as string;
    const pageApi = await api(
      w.ann,
      "GET",
      `/v1/search?query=budget&scope=tasks&limit=2&cursor=${encodeURIComponent(next)}`,
    );
    const pageCli = await cli(
      w.ann,
      "search",
      "budget",
      "--in",
      "tasks",
      "--limit",
      "2",
      "--cursor",
      next,
    );
    const pageMcp = await mcp(w.ann, { query: "budget", scope: "tasks", limit: 2, cursor: next });
    expect(pageCli.data).toEqual(pageApi.data);
    expect(pageMcp.structuredContent).toEqual(pageApi.data);
    expect(pageApi.data.results).toHaveLength(2);
    expect(pageApi.data.next).toBeNull();
  });

  it("a quoted multi-word query works in the CLI, and a typed in: works on every surface", async () => {
    const { w } = await seeded();
    const a = await cli(w.ann, "search", "review budget", "--in", "tasks");
    expect(a.data).toMatchObject({ query: "review budget" });
    const t = await api(w.ann, "GET", `/v1/search?query=${encodeURIComponent("budget in:drive")}`);
    expect(t.data.scope.value).toBe("drive");
    expect((await cli(w.ann, "search", "budget in:drive")).data).toEqual(t.data);
    expect((await mcp(w.ann, { query: "budget in:drive", limit: 20 })).structuredContent).toEqual(
      t.data,
    );
  });

  it("refuse the same things: an unknown or forbidden location, a bad cursor and an empty query", async () => {
    const { w, drive } = await seeded();
    const forbidden = `drive/${drive}`;
    const a = await api(
      w.cy,
      "GET",
      `/v1/search?query=budget&scope=${encodeURIComponent(forbidden)}`,
    );
    const c = await cli(w.cy, "search", "budget", "--in", forbidden);
    const m = await mcp(w.cy, { query: "budget", scope: forbidden, limit: 20 });
    expect(a.status).toBe(404);
    expect(c.ok).toBe(false);
    expect(c.code).toBe(a.code);
    expect(m.isError).toBe(true);
    expect(m.content[0]!.text).toContain("not found");

    const bad = await api(w.ann, "GET", "/v1/search?query=budget&cursor=nope");
    expect(bad.code).toBe("invalid_cursor");
    expect((await cli(w.ann, "search", "budget", "--cursor", "nope")).code).toBe("invalid_cursor");
    expect((await mcp(w.ann, { query: "budget", cursor: "nope", limit: 20 })).isError).toBe(true);

    expect((await cli(w.ann, "search")).ok).toBe(false);
    expect((await mcp(w.ann, { query: "", limit: 20 })).isError).toBe(true);
  });

  it("shows two agents with different grants different answers on every surface", async () => {
    const { w } = await seeded();
    expect((await cli(w.cy, "search", "budget")).data.results).toEqual([]);
    expect((await mcp(w.cy, { query: "budget", limit: 20 })).structuredContent.results).toEqual([]);
    expect(
      (await mcp(w.ann, { query: "budget", limit: 20 })).structuredContent.results.length,
    ).toBeGreaterThan(0);
  });

  it("marks the MCP answer as untrusted text, because it carries text from files and mail", async () => {
    const { w } = await seeded();
    const r = await request("/mcp", {
      method: "POST",
      bearer: w.ann.key,
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: ++n,
        method: "tools/call",
        params: { name: "search", arguments: { query: "budget", limit: 3 } },
      }),
      headers: { "content-type": "application/json" },
    });
    expect(JSON.stringify(await r.json())).toMatch(/untrusted/i);
  });
});

describe("the console route", () => {
  it("answers a request with no signed-in person with 401 and nothing else", async () => {
    const refused = await consoleSearch(
      new Request("https://app.test/api/search?query=budget"),
      {} as never,
    );
    expect(refused.status).toBe(401);
  });
});

describe("the Cloudflare backend", () => {
  function fake() {
    const created: Record<string, unknown>[] = [];
    const searches: { instance_ids: string[]; kind?: string | undefined }[] = [];
    let failing = false;
    const binding: AiSearchBinding = {
      create: async (options) => {
        created.push(options);
      },
      get: () => ({ update: async () => {}, jobs: { create: async () => {} } }),
      search: async (options) => {
        if (failing) throw new Error("boom");
        const o = (
          options as {
            ai_search_options: {
              instance_ids: string[];
              retrieval: { filters?: { kind: string } };
            };
          }
        ).ai_search_options;
        searches.push({ instance_ids: o.instance_ids, kind: o.retrieval.filters?.kind });
        return {
          chunks: [
            {
              instance_id: o.instance_ids[0] ?? "",
              score: 0.9,
              text: "# Quarterly report\n\n- **kind:** task\n\nbody",
              item: {
                key: "task__tk_1.md",
                timestamp: 1_700_000_000_000,
                metadata: { kind: "task" },
              },
            },
          ],
        };
      },
    };
    return { binding, created, searches, fail: () => (failing = true) };
  }

  it("creates private instances from the registry's own ids, refreshes them every 15 minutes at most and maps chunks to hits", async () => {
    const f = fake();
    const backend = cloudflareBackend(f.binding, { tokenId: "tok" });
    await backend.ensure({
      kind: "drive",
      instance: "ix-aaa",
      workspaceId: "ws",
      bucket: "bucket-1",
    });
    await backend.ensure({
      kind: "records",
      instance: "ix-app",
      workspaceId: "ws",
      query: "SELECT 1",
    });
    expect(f.created[1]).toEqual({
      id: "ix-app",
      custom_metadata: ["kind", "updated", "revision"].map((field_name) => ({
        field_name,
        data_type: "text",
      })),
    });
    await backend.ensure({
      kind: "table",
      instance: "ix-bbb",
      workspaceId: "ws",
      d1: "customer-uuid",
      table: "orders",
      columns: ["id"],
      query: "SELECT 1",
    });
    expect(f.created[0]).toMatchObject({
      id: "ix-aaa",
      type: "r2",
      source: "bucket-1",
      token_id: "tok",
      sync_interval: SYNC_INTERVAL_SECONDS,
      indexing_options: { use_ocr: true },
    });
    expect(f.created[2]).toMatchObject({
      id: "ix-bbb",
      type: "d1",
      source: "customer-uuid",
      token_id: "tok",
      source_params: { d1: { query: "SELECT 1", template: "labelled" } },
    });
    expect(SYNC_INTERVAL_SECONDS).toBeGreaterThanOrEqual(900);
    const hits = await backend.search({
      instances: ["ix-bbb"],
      query: "report",
      limit: 5,
      kind: "task",
    });
    expect(f.searches[0]).toEqual({ instance_ids: ["ix-bbb"], kind: "task" });
    expect(hits).toEqual([
      {
        instance: "ix-bbb",
        key: "task__tk_1.md",
        score: 0.9,
        text: expect.stringContaining("Quarterly"),
        at: 1_700_000_000_000,
        metadata: { kind: "task" },
      },
    ]);
  });

  it("refuses to name more than 10 instances in one request and turns a Cloudflare failure into a clean 503", async () => {
    const f = fake();
    const backend = cloudflareBackend(f.binding, { tokenId: "tok" });
    await expect(
      backend.search({
        instances: Array.from({ length: 11 }, (_, i) => `ix-${i}`),
        query: "x",
        limit: 5,
      }),
    ).rejects.toThrow(/at most 10/);
    f.fail();
    await expect(
      backend.search({ instances: ["ix-1"], query: "x", limit: 5 }),
    ).rejects.toMatchObject({ status: 503, code: "search_unavailable" });
  });

  it("updates an instance that already exists instead of failing, without trying to change its source", async () => {
    const f = fake();
    const updates: Record<string, unknown>[] = [];
    f.binding.create = async () => {
      throw new Error("instance already exists");
    };
    f.binding.get = () => ({ update: async (body) => void updates.push(body) });
    await cloudflareBackend(f.binding, { tokenId: "tok" }).ensure({
      kind: "drive",
      instance: "ix-1",
      workspaceId: "ws",
      bucket: "b",
    });
    expect(updates).toMatchObject([{ paused: false, sync_interval: SYNC_INTERVAL_SECONDS }]);
    expect(updates[0]).not.toHaveProperty("source");
    expect(updates[0]).not.toHaveProperty("type");
  });

  it("reads the newest sync job with Cloudflare's UTC times, and pauses an instance", async () => {
    const f = fake();
    const updates: Record<string, unknown>[] = [];
    f.binding.get = () => ({
      update: async (body) => void updates.push(body),
      stats: async () => ({ error: 1 }),
      jobs: {
        create: async () => {},
        list: async () => ({
          result: [
            {
              started_at: "2026-12-16 10:00:00",
              ended_at: "2026-12-16 10:01:00",
              end_reason: "old",
            },
            {
              started_at: "2026-12-16 18:48:18",
              ended_at: "2026-12-16 18:49:00",
              end_reason: null,
            },
          ],
        }),
      },
    });
    const connected = cloudflareBackend(f.binding, { tokenId: "tok" }).connected!;
    expect(await connected.latestSync("ix-1")).toEqual({
      startedAt: Date.UTC(2026, 11, 16, 18, 48, 18),
      endedAt: Date.UTC(2026, 11, 16, 18, 49, 0),
      endReason: "",
      failedItems: 1,
    });
    await connected.pause("ix-1");
    expect(updates).toEqual([{ paused: true }]);
  });

  it("serves permitted records from Postgres while the item service is unavailable", async () => {
    const { w } = await seeded();
    const taskRefs = ((await api(w.ann, "GET", "/v1/tasks")).data.tasks as { id: string }[])
      .map((t) => `task/${t.id}`)
      .sort();
    await api(w.bob, "POST", "/v1/tasks", { title: "Secret budget" });
    const f = fake();
    useBackend(cloudflareBackend(f.binding, { tokenId: "tok" }), [w.workspaceId]);
    // Postgres workspace records never pass through the connected D1 or R2 service.
    await api(w.ann, "GET", "/v1/search?query=budget&scope=tasks");
    await runSearchSync();
    await runSearchSync();
    const out = await api(w.ann, "GET", "/v1/search?query=budget&scope=tasks");
    expect(out.status).toBe(200);
    expect(out.data.results.map((r: { ref: string }) => r.ref).sort()).toEqual(taskRefs);
    expect(JSON.stringify(out.data)).not.toMatch(/Secret|notmine/);
    expect(f.created).toHaveLength(1);
    expect(f.created[0]).not.toHaveProperty("source");
    expect(f.created[0]).not.toHaveProperty("token_id");
    expect(f.searches).toHaveLength(0);
  });
});

describe("Admin reads without manager permissions (#255)", () => {
  it("selects the same private tasks and events in planning and search, then loses access on demotion", async () => {
    const { boss, ann, bob, cy } = await seedWorld();
    const event = {
      title: "Test skylark appointment",
      start: "2026-12-14T09:00:00+04:00",
      end: "2026-12-14T09:30:00+04:00",
    };
    for (const owner of [ann, cy]) {
      const list = (await api(owner, "POST", "/v1/tasks/lists", { name: "Test list" })).data.list
        .id;
      expect(
        (await api(owner, "POST", "/v1/tasks", { list, title: `Test skylark task ${owner.slug}` }))
          .status,
      ).toBe(201);
      expect(
        (
          await api(owner, "POST", "/v1/calendar/events", {
            ...event,
            title: `${event.title} ${owner.slug}`,
          })
        ).status,
      ).toBe(201);
    }
    const reads = [
      { path: "/v1/tasks?", args: ["tasks", "list"], title: "Test skylark task ann" },
      {
        path: "/v1/calendar/events?from=2026-12-14&to=2026-12-15&",
        args: ["calendar", "events", "list", "--from", "2026-12-14", "--to", "2026-12-15"],
        title: `${event.title} ann`,
      },
      {
        path: "/v1/search?query=skylark&",
        args: ["search", "skylark"],
        title: "Test skylark task ann",
      },
    ];
    const foreign = (await seedWorld()).ann;
    for (const role of ["admin", "agent"]) {
      expect((await api(boss, "PATCH", `/v1/agents/${bob.id}`, { role })).status).toBe(200);
      const admin = role === "admin";
      for (const { path, args, title } of reads) {
        const rest = await api(bob, "GET", `${path}agent=${ann.id}`);
        const cmd = await cli(bob, ...args, "--agent", ann.slug);
        expect(rest.status, path).toBe(admin ? 200 : 403);
        if (admin) {
          expect(cmd.data, path).toEqual(rest.data);
          expect(JSON.stringify(rest.data), path).toContain(title);
          expect(JSON.stringify(rest.data), path).not.toContain("skylark task cy");
          expect(JSON.stringify(rest.data), path).not.toContain("skylark appointment cy");
          expect((await api(bob, "GET", `${path}agent=${foreign.id}`)).status).toBe(404);
        } else expect(cmd.code, path).toBe("forbidden");
      }
      const search = await mcp(bob, { query: "skylark", agent: ann.id });
      if (admin) {
        const response = await api(bob, "GET", `/v1/search?query=skylark&agent=${ann.id}`);
        expect(search.structuredContent).toEqual(response.data);
        expect(response.data.results.map((hit: { title: string }) => hit.title).sort()).toEqual([
          `${event.title} ann`,
          "Test skylark task ann",
        ]);
        const events = await db.select().from(searchEvents).where(eq(searchEvents.agentId, ann.id));
        expect(events.map((row) => row.via).sort()).toEqual(["api", "api", "api", "mcp"]);
        expect(events.every((row) => row.actorId === bob.id)).toBe(true);
        for (const hit of response.data.results) {
          const ref = `/v1/items/resolve?ref=${encodeURIComponent(hit.ref)}`;
          const selected = await api(bob, "GET", `${ref}&agent=ann`);
          expect(selected.data.item.access).toEqual({ read: true, comment: false });
          expect((await api(bob, "GET", `${ref}&agent=cy`)).status).toBe(404);
        }
      } else expect(search.isError).toBe(true);
      expect(
        (await api(bob, "POST", "/v1/tasks/lists?agent=ann", { name: "Test denied" })).status,
      ).toBe(403);
      expect((await api(bob, "POST", "/v1/calendar/events?agent=ann", event)).status).toBe(403);
      expect((await api(bob, "GET", "/v1/me")).data.agent.id).toBe(bob.id);
    }
  });
});
