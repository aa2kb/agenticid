import { beforeEach, describe, expect, it, vi } from "vitest";

import { consoleSearch } from "@/server/search/console";

import { request } from "../../../support/app";
import { searchOutput } from "../../../support/search-output";
import { api, cli } from "../../../support/teams-world";
import { clientScenarios } from "./client-scenarios";
import { installLocalSearch } from "./install-local-search";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/storage", async () => (await import("../../../support/storage")).voidStorageMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());
vi.mock("@/server/clerk-orgs", () => ({ memberClerkIds: async () => [] }));

beforeEach(() => {
  installLocalSearch();
});

const { mcp, seeded } = clientScenarios;

it("answer the same data, page by page, with the same flags and inputs", async () => {
  const { workspace } = await seeded();
  const viaApi = await api(workspace.ann, "GET", "/v1/search?query=budget&scope=tasks&limit=2");
  const viaCli = await cli(workspace.ann, "search", "budget", "--in", "tasks", "--limit", "2");
  const viaMcp = await mcp(workspace.ann, { query: "budget", scope: "tasks", limit: 2 });
  expect(viaApi.status).toBe(200);
  expect(searchOutput.page(viaApi.data).results).toHaveLength(2);
  expect(viaCli.ok).toBe(true);
  expect(viaCli.data).toEqual(viaApi.data);
  expect(viaMcp.structuredContent).toEqual(viaApi.data);

  const next = searchOutput.required(searchOutput.page(viaApi.data).next);
  const pageApi = await api(
    workspace.ann,
    "GET",
    `/v1/search?query=budget&scope=tasks&limit=2&cursor=${encodeURIComponent(next)}`,
  );
  const pageCli = await cli(
    workspace.ann,
    "search",
    "budget",
    "--in",
    "tasks",
    "--limit",
    "2",
    "--cursor",
    next,
  );
  const pageMcp = await mcp(workspace.ann, {
    query: "budget",
    scope: "tasks",
    limit: 2,
    cursor: next,
  });
  expect(pageCli.data).toEqual(pageApi.data);
  expect(pageMcp.structuredContent).toEqual(pageApi.data);
  expect(searchOutput.page(pageApi.data).results).toHaveLength(2);
  expect(searchOutput.page(pageApi.data).next).toBeNull();
});

it("a quoted multi-word query works in the CLI, and a typed in: works on every surface", async () => {
  const { workspace } = await seeded();
  const quoted = await cli(workspace.ann, "search", "review budget", "--in", "tasks");
  expect(quoted.data).toMatchObject({ query: "review budget" });
  const t = await api(
    workspace.ann,
    "GET",
    `/v1/search?query=${encodeURIComponent("budget in:drive")}`,
  );
  expect(searchOutput.page(t.data).scope.value).toBe("drive");
  expect((await cli(workspace.ann, "search", "budget in:drive")).data).toEqual(t.data);
  expect(
    (await mcp(workspace.ann, { query: "budget in:drive", limit: 20 })).structuredContent,
  ).toEqual(t.data);
});

it("refuse the same things: an unknown or forbidden location, a bad cursor and an empty query", async () => {
  const { workspace, drive } = await seeded();
  const forbidden = `drive/${drive}`;
  const denied = await api(
    workspace.cy,
    "GET",
    `/v1/search?query=budget&scope=${encodeURIComponent(forbidden)}`,
  );
  const c = await cli(workspace.cy, "search", "budget", "--in", forbidden);
  const refusal = await mcp(workspace.cy, { query: "budget", scope: forbidden, limit: 20 });
  expect(denied.status).toBe(404);
  expect(c.ok).toBe(false);
  expect(c.code).toBe(denied.code);
  expect(refusal.isError).toBe(true);
  expect(searchOutput.required(refusal.content[0]).text).toContain("not found");

  const bad = await api(workspace.ann, "GET", "/v1/search?query=budget&cursor=nope");
  expect(bad.code).toBe("invalid_cursor");
  expect((await cli(workspace.ann, "search", "budget", "--cursor", "nope")).code).toBe(
    "invalid_cursor",
  );
  expect((await mcp(workspace.ann, { query: "budget", cursor: "nope", limit: 20 })).isError).toBe(
    true,
  );

  expect((await cli(workspace.ann, "search")).ok).toBe(false);
  expect((await mcp(workspace.ann, { query: "", limit: 20 })).isError).toBe(true);
});

it("shows two agents with different grants different answers on every surface", async () => {
  const { workspace } = await seeded();
  expect(searchOutput.page((await cli(workspace.cy, "search", "budget")).data).results).toEqual([]);
  expect(
    searchOutput.page((await mcp(workspace.cy, { query: "budget", limit: 20 })).structuredContent)
      .results,
  ).toEqual([]);
  expect(
    searchOutput.page((await mcp(workspace.ann, { query: "budget", limit: 20 })).structuredContent)
      .results.length,
  ).toBeGreaterThan(0);
});

it("marks the MCP answer as untrusted text, because it carries text from files and mail", async () => {
  const { workspace } = await seeded();
  const reply = await request("/mcp", {
    method: "POST",
    bearer: workspace.ann.key,
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name: "search", arguments: { query: "budget", limit: 3 } },
    }),
    headers: { "content-type": "application/json" },
  });
  expect(JSON.stringify(await reply.json())).toMatch(/untrusted/i);
});

describe("the console route", () => {
  it("answers a request with no signed-in person with 401 and nothing else", async () => {
    // The signed-out request reaches the handler without the required actor or caller.
    const requestWithoutUser = new Request("https://app.test/api/search?query=budget");
    const refused: unknown = await Reflect.apply(consoleSearch, undefined, [
      requestWithoutUser,
      {},
    ]);
    if (!(refused instanceof Response)) throw new TypeError("Expected an HTTP refusal");
    expect(refused.status).toBe(401);
  });
});
