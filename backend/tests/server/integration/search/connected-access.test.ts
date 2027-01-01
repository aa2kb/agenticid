import { afterEach, describe, expect, it as base, vi } from "vitest";

import { includesWorkspace } from "@/server/search/workspace-scope";

import { request } from "../../../support/app";
import { searchOutput } from "../../../support/search-output";
import { installSearch } from "../../../support/stores";
import { api, cli, seedWorld } from "../../../support/teams-world";
import type { Person } from "../../../support/teams-world";
import { connectedFixtures } from "./connected-fixtures";
import { installConnectedSearch } from "./install-connected-search";

const { findMatches } = searchOutput;

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/storage", async () => (await import("../../../support/storage")).voidStorageMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());
vi.mock("@/server/clerk-orgs", () => ({ memberClerkIds: async () => [] }));

const it = base.extend("backend", { auto: true }, installConnectedSearch);

afterEach(() => {
  vi.restoreAllMocks();
});
const { titles, indexes, createTaskList, syncSearch, firstSync } = connectedFixtures;
describe("API, CLI and MCP with connected sources", () => {
  it("answer the same data and the same refusals", async ({ backend }) => {
    const workspace = await seedWorld();
    await api(workspace.ann, "POST", "/v1/tasks", {
      list: await createTaskList(workspace.ann),
      title: "Budget review",
    });
    await findMatches(workspace.ann, "budget");
    await firstSync(backend);
    const viaMcp = async (who: Person): Promise<unknown> => {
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
      return searchOutput.mcpResult(await reply.json()).structuredContent;
    };
    const viaApi = await findMatches(workspace.ann, "budget", "&scope=tasks");
    expect(titles(viaApi)).toEqual(["Budget review"]);
    expect((await cli(workspace.ann, "search", "budget", "--in", "tasks")).data).toEqual(
      viaApi.data,
    );
    expect(await viaMcp(workspace.ann)).toEqual(viaApi.data);
    const other = await findMatches(workspace.cy, "budget", "&scope=tasks");
    expect(other.data.results).toEqual([]);
    expect((await cli(workspace.cy, "search", "budget", "--in", "tasks")).data).toEqual(other.data);
    expect(await viaMcp(workspace.cy)).toEqual(other.data);
  });
});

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

it("uses Cloudflare only for the listed workspace", async ({ backend }) => {
  const pilot = await seedWorld();
  const other = await seedWorld();
  installSearch(backend, [pilot.workspaceId]);
  for (const workspace of [pilot, other]) {
    await api(workspace.ann, "POST", "/v1/tasks", {
      list: await createTaskList(workspace.ann),
      title: "Kestrel task",
    });
  }
  await findMatches(pilot.ann, "kestrel");
  await findMatches(other.ann, "kestrel");
  await firstSync(backend);
  expect(titles(await findMatches(other.ann, "kestrel"))).toEqual(["Kestrel task"]);
  expect([...backend.specs.values()].map((s) => s.workspaceId)).toEqual([pilot.workspaceId]);
});

it("stops an unlisted workspace's sync, and starts anew on its return", async ({ backend }) => {
  const workspace = await seedWorld();
  installSearch(backend, [workspace.workspaceId]);
  await api(workspace.ann, "POST", "/v1/tasks", {
    list: await createTaskList(workspace.ann),
    title: "Plover task",
  });
  await findMatches(workspace.ann, "plover");
  await firstSync(backend);
  const [first] = await indexes();

  installSearch(backend, []);
  backend.searched.length = 0;
  expect(titles(await findMatches(workspace.ann, "plover"))).toEqual(["Plover task"]);
  expect(backend.searched).toEqual([]);
  expect(await syncSearch(backend)).toMatchObject({ stopped: 1 });
  expect([...backend.paused]).toEqual([searchOutput.required(first).instance]);
  expect(titles(await findMatches(workspace.ann, "plover"))).toEqual(["Plover task"]);

  installSearch(backend, [workspace.workspaceId]);
  expect(titles(await findMatches(workspace.ann, "plover"))).toEqual(["Plover task"]);
  expect(searchOutput.required((await indexes())[0]).instance).not.toBe(
    searchOutput.required(first).instance,
  );
});
