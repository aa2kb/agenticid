/**
 * The built-in matcher in production mode (issue #195, phase 1): which backend runs without Cloudflare configuration, and what
 * happens when an index reaches its cap. Permissions and revocation must hold exactly the same at the cap.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { searchBackend } from "@/server/search/backend";
import { createCollector } from "@/server/search/collect";
import { localBackend } from "@/server/search/local";
import type { LocalBackend } from "@/server/search/local";

import { request } from "../support/app";
import { memoryD1 } from "../support/memory-d1";
import { installDatabases, installMemoryDrive, installSearch } from "../support/stores";
import { api, cli, seedWorld } from "../support/teams-world";
import type { Person } from "../support/teams-world";

vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());
vi.mock("void/storage", async () => (await import("../support/storage")).voidStorageMock());
vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());
vi.mock("@/server/clerk-orgs", () => ({ memberClerkIds: async () => [] }));

let backend: LocalBackend;
beforeEach(() => {
  installDatabases(memoryD1());
  installMemoryDrive();
  backend = localBackend(createCollector(), 0);
  installSearch(backend);
});
/** A matcher whose indexes hold at most this many items of a kind. */
const capAt = (maxDocs: number): void => {
  backend = localBackend(createCollector(maxDocs), 0);
  installSearch(backend);
};

const find = (who: Person, query: string, extra = "") =>
  api(who, "GET", `/v1/search?query=${encodeURIComponent(query)}${extra}`);
const titles = (out: { data: { results: { title: string }[] } }) =>
  out.data.results.map((r) => r.title).sort();
const wait = () => new Promise((resolve) => setTimeout(resolve, 4));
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

describe("production mode without Cloudflare configuration", () => {
  it("runs the built-in matcher, never Cloudflare AI Search", async () => {
    installSearch(null);
    const configured = await searchBackend();
    expect(configured.mode).toBe("local");
  });

  it("builds a Worker without an AI Search binding when AI_SEARCH_NAMESPACE is not set", async () => {
    const before = process.env.AI_SEARCH_NAMESPACE;
    delete process.env.AI_SEARCH_NAMESPACE;
    try {
      vi.resetModules();
      const config = (await import("../../void.config")).default as unknown as {
        cloudflare?: Record<string, unknown>;
      };
      expect(JSON.stringify(config)).not.toMatch(/ai_search|AI_SEARCH/);
      expect(config.cloudflare).toBeDefined();
    } finally {
      if (before !== undefined) process.env.AI_SEARCH_NAMESPACE = before;
    }
  });
});

describe("when an index reaches its cap", () => {
  it("keeps the newest files, finds them, fails nothing and shows the other agent nothing", async () => {
    capAt(3);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const w = await seedWorld();
    const drive = await privateDrive(w.ann);
    for (const n of [1, 2, 3, 4, 5]) {
      await upload(w.ann, drive, `report-${n}.txt`, `quarterly figures ${n}`);
      await wait();
    }
    const out = await find(w.ann, "quarterly");
    expect(out.status).toBe(200);
    expect(titles(out)).toEqual(["report-3.txt", "report-4.txt", "report-5.txt"]);
    expect((await find(w.cy, "quarterly")).data.results).toEqual([]);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("reached its cap"));
    warn.mockRestore();
  });

  it("still drops a deleted item and a revoked grant at the cap", async () => {
    capAt(2);
    const w = await seedWorld();
    const drive = (await api(w.ann, "POST", "/v1/drives", { name: "Legal" })).data.drive
      .id as string;
    for (const n of [1, 2, 3]) {
      await upload(w.ann, drive, `contract-${n}.txt`, `contract renewal ${n}`);
      await wait();
    }
    const grant = (
      await api(w.ann, "PUT", `/v1/drives/${drive}/grants`, {
        subjectType: "agent",
        subjectId: w.bob.id,
        role: "viewer",
      })
    ).data.grant.id as string;
    expect(titles(await find(w.bob, "contract"))).toEqual(["contract-2.txt", "contract-3.txt"]);
    backend.pause();
    await api(w.ann, "DELETE", `/v1/drives/${drive}/grants/${grant}`);
    expect((await find(w.bob, "contract")).data.results).toEqual([]);
    expect(titles(await find(w.ann, "contract"))).toEqual(["contract-2.txt", "contract-3.txt"]);
  });

  it("keeps the newest rows of a table and the newest tasks, and a busy kind does not push another kind out", async () => {
    capAt(2);
    const w = await seedWorld();
    const list = (await api(w.ann, "POST", "/v1/tasks/lists", { name: "Launch" })).data.list
      .id as string;
    await api(w.ann, "POST", "/v1/calendar/events", {
      title: "Invoice review",
      start: "2026-12-14T09:00:00+04:00",
      end: "2026-12-14T09:30:00+04:00",
    });
    for (const n of [1, 2, 3, 4]) {
      await wait();
      await api(w.ann, "POST", "/v1/tasks", { list, title: `Invoice task ${n}` });
    }
    const all = await find(w.ann, "invoice");
    expect(titles(all)).toEqual(["Invoice review", "Invoice task 3", "Invoice task 4"]);

    const db = (await api(w.ann, "POST", "/v1/databases", { name: "Orders" })).data.database
      .id as string;
    await api(w.ann, "POST", `/v1/databases/${db}/tables`, {
      key: "requests",
      fields: [{ name: "title", type: "short_text" }],
    });
    for (const n of [1, 2, 3]) {
      await wait();
      await api(w.ann, "POST", `/v1/databases/${db}/tables/requests/rows`, {
        data: { title__text: `Dispatch ${n}` },
      });
    }
    expect(titles(await find(w.ann, "dispatch", `&scope=table/${db}/requests`))).toEqual([
      "Dispatch 2",
      "Dispatch 3",
    ]);
  });
});

describe("API, CLI and MCP at the cap", () => {
  it("answer the same data and the same refusals when the index is full", async () => {
    capAt(2);
    const w = await seedWorld();
    const list = (await api(w.ann, "POST", "/v1/tasks/lists", { name: "Launch" })).data.list
      .id as string;
    for (const n of [1, 2, 3, 4]) {
      await wait();
      await api(w.ann, "POST", "/v1/tasks", { list, title: `Budget review ${n}` });
    }
    const viaApi = await api(w.ann, "GET", "/v1/search?query=budget&scope=tasks");
    const viaCli = await cli(w.ann, "search", "budget", "--in", "tasks");
    const mcpReply = await request("/mcp", {
      method: "POST",
      bearer: w.ann.key,
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "search", arguments: { query: "budget", scope: "tasks" } },
      }),
      headers: { "content-type": "application/json" },
    });
    const viaMcp = ((await mcpReply.json()) as { result: { structuredContent: unknown } }).result
      .structuredContent;
    expect(titles(viaApi)).toEqual(["Budget review 3", "Budget review 4"]);
    expect(viaCli.data).toEqual(viaApi.data);
    expect(viaMcp).toEqual(viaApi.data);
    // The other agent sees nothing, on every surface.
    const other = await api(w.cy, "GET", "/v1/search?query=budget&scope=tasks");
    expect(other.data.results).toEqual([]);
    expect((await cli(w.cy, "search", "budget", "--in", "tasks")).data).toEqual(other.data);
  });
});
