import { beforeEach, describe, expect, it, vi } from "vitest";

import { searchBackend } from "@/server/search/backend";
import { createCollector } from "@/server/search/collect";
import { localBackend } from "@/server/search/local";
import type { LocalBackend } from "@/server/search/local";

import { request } from "../../../support/app";
import { searchOutput } from "../../../support/search-output";
import { installSearch } from "../../../support/stores";
import { api, cli, seedWorld } from "../../../support/teams-world";
import { installLocalSearch } from "./install-local-search";
import { upload } from "./upload";

const { privateDrive, findMatches } = searchOutput;

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/storage", async () => (await import("../../../support/storage")).voidStorageMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());
vi.mock("@/server/clerk-orgs", () => ({ memberClerkIds: async () => [] }));

beforeEach(() => {
  installLocalSearch();
});

/** A matcher whose indexes hold at most this many items of a kind. */
const capAt = (maxDocs: number): LocalBackend => {
  const backend = localBackend(createCollector(maxDocs), 0);
  installSearch(backend);
  return backend;
};

const titles = (out: { data: { results: { title: string }[] } }): string[] =>
  out.data.results.map((r) => r.title).toSorted();
const wait = (): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, 4);
  });

describe("production mode without Cloudflare configuration", () => {
  it("runs the built-in matcher, never Cloudflare AI Search", async () => {
    installSearch(null);
    const configured = await searchBackend();
    expect(configured.mode).toBe("local");
  });

  it.each([undefined, ""])(
    "builds a Worker without an AI Search binding when AI_SEARCH_NAMESPACE is %j",
    async (namespace) => {
      vi.stubEnv("AI_SEARCH_NAMESPACE", namespace);

      try {
        vi.resetModules();
        const config = (await import("../../../../void.config")).default;

        expect(JSON.stringify(config)).not.toMatch(/ai_search|AI_SEARCH/);
        expect(config.cloudflare).toBeDefined();
      } finally {
        vi.unstubAllEnvs();
      }
    },
  );
});

it("keeps the newest files, finds them, fails nothing and shows the other agent nothing", async () => {
  capAt(3);
  const warn = vi.spyOn(console, "warn").mockReturnValue();
  const workspace = await seedWorld();
  const drive = await privateDrive(workspace.ann);
  for (const number of [1, 2, 3, 4, 5]) {
    await upload(workspace.ann, drive, {
      name: `report-${number}.txt`,
      text: `quarterly figures ${number}`,
    });
    await wait();
  }
  const out = await findMatches(workspace.ann, "quarterly");
  expect(out.status).toBe(200);
  expect(titles(out)).toEqual(["report-3.txt", "report-4.txt", "report-5.txt"]);
  expect((await findMatches(workspace.cy, "quarterly")).data.results).toEqual([]);
  expect(warn).toHaveBeenCalledWith(expect.stringContaining("reached its cap"));
  warn.mockRestore();
});

it("still drops a deleted item and a revoked grant at the cap", async () => {
  const backend = capAt(2);
  const workspace = await seedWorld();
  const drive = searchOutput.resourceId(
    await api(workspace.ann, "POST", "/v1/drives", { name: "Legal" }),
    "drive",
  );
  for (const number of [1, 2, 3]) {
    await upload(workspace.ann, drive, {
      name: `contract-${number}.txt`,
      text: `contract renewal ${number}`,
    });
    await wait();
  }
  const grant = searchOutput.resourceId(
    await api(workspace.ann, "PUT", `/v1/drives/${drive}/grants`, {
      subjectType: "agent",
      subjectId: workspace.bob.id,
      role: "viewer",
    }),
    "grant",
  );
  expect(titles(await findMatches(workspace.bob, "contract"))).toEqual([
    "contract-2.txt",
    "contract-3.txt",
  ]);
  backend.pause();
  await api(workspace.ann, "DELETE", `/v1/drives/${drive}/grants/${grant}`);
  expect((await findMatches(workspace.bob, "contract")).data.results).toEqual([]);
  expect(titles(await findMatches(workspace.ann, "contract"))).toEqual([
    "contract-2.txt",
    "contract-3.txt",
  ]);
});

it("keeps the newest rows of a table and the newest tasks, and a busy kind does not push another kind out", async () => {
  capAt(2);
  const workspace = await seedWorld();
  const list = searchOutput.resourceId(
    await api(workspace.ann, "POST", "/v1/tasks/lists", { name: "Launch" }),
    "list",
  );
  await api(workspace.ann, "POST", "/v1/calendar/events", {
    title: "Invoice review",
    start: "2026-12-14T09:00:00+04:00",
    end: "2026-12-14T09:30:00+04:00",
  });
  for (const number of [1, 2, 3, 4]) {
    await wait();
    await api(workspace.ann, "POST", "/v1/tasks", { list, title: `Invoice task ${number}` });
  }
  const all = await findMatches(workspace.ann, "invoice");
  expect(titles(all)).toEqual(["Invoice review", "Invoice task 3", "Invoice task 4"]);

  const db = searchOutput.resourceId(
    await api(workspace.ann, "POST", "/v1/databases", { name: "Orders" }),
    "database",
  );
  await api(workspace.ann, "POST", `/v1/databases/${db}/tables`, {
    key: "requests",
    fields: [{ name: "title", type: "short_text" }],
  });
  for (const number of [1, 2, 3]) {
    await wait();
    await api(workspace.ann, "POST", `/v1/databases/${db}/tables/requests/rows`, {
      data: { title__text: `Dispatch ${number}` },
    });
  }
  expect(
    titles(await findMatches(workspace.ann, "dispatch", `&scope=table/${db}/requests`)),
  ).toEqual(["Dispatch 2", "Dispatch 3"]);
});

describe("API, CLI and MCP at the cap", () => {
  it("answer the same data and the same refusals when the index is full", async () => {
    capAt(2);
    const workspace = await seedWorld();
    const list = searchOutput.resourceId(
      await api(workspace.ann, "POST", "/v1/tasks/lists", { name: "Launch" }),
      "list",
    );
    for (const number of [1, 2, 3, 4]) {
      await wait();
      await api(workspace.ann, "POST", "/v1/tasks", { list, title: `Budget review ${number}` });
    }
    const viaApi = await findMatches(workspace.ann, "budget", "&scope=tasks");
    const viaCli = await cli(workspace.ann, "search", "budget", "--in", "tasks");
    const mcpReply = await request("/mcp", {
      method: "POST",
      bearer: workspace.ann.key,
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "search", arguments: { query: "budget", scope: "tasks" } },
      }),
      headers: { "content-type": "application/json" },
    });
    const viaMcp = searchOutput.mcpResult(await mcpReply.json()).structuredContent;
    expect(titles(viaApi)).toEqual(["Budget review 3", "Budget review 4"]);
    expect(viaCli.data).toEqual(viaApi.data);
    expect(viaMcp).toEqual(viaApi.data);
    // The other agent sees nothing, on every surface.
    const other = await findMatches(workspace.cy, "budget", "&scope=tasks");
    expect(other.data.results).toEqual([]);
    expect((await cli(workspace.cy, "search", "budget", "--in", "tasks")).data).toEqual(other.data);
  });
});
