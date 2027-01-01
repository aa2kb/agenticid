import { afterEach, expect, it as base, vi } from "vitest";

import { CHECK_MS, RETRY_MS } from "@/server/search/follow-index";

import { searchOutput } from "../../../support/search-output";
import { api, seedWorld } from "../../../support/teams-world";
import { connectedFixtures } from "./connected-fixtures";
import { installConnectedSearch } from "./install-connected-search";
import { upload } from "./upload";

const { findMatches } = searchOutput;

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/storage", async () => (await import("../../../support/storage")).voidStorageMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());
vi.mock("@/server/clerk-orgs", () => ({ memberClerkIds: async () => [] }));

const it = base.extend("backend", { auto: true }, installConnectedSearch);

afterEach(() => {
  vi.restoreAllMocks();
});
const { titles, indexes, createTaskList, database, addRow, syncSearch, firstSync } =
  connectedFixtures;

it("retries a refused creation later and keeps answering meanwhile", async ({ backend }) => {
  vi.spyOn(console, "error").mockReturnValue();
  const workspace = await seedWorld();
  await api(workspace.ann, "POST", "/v1/tasks", {
    list: await createTaskList(workspace.ann),
    title: "Harbour permit",
  });
  await findMatches(workspace.ann, "harbour");
  backend.refuse = "query returns no rows";
  await syncSearch(backend);
  expect(await indexes()).toMatchObject([
    { status: "pending", lastError: "query returns no rows" },
  ]);
  backend.refuse = null;
  backend.now += 60_000;
  await syncSearch(backend);
  expect(backend.specs.size).toBe(0);
  expect(titles(await findMatches(workspace.ann, "harbour"))).toEqual(["Harbour permit"]);
  backend.now += RETRY_MS;
  await firstSync(backend);
  expect(await indexes()).toMatchObject([{ status: "ready", lastError: "" }]);
});

it("records a failed sync, retries later and reports skipped items", async ({ backend }) => {
  vi.spyOn(console, "warn").mockReturnValue();
  const workspace = await seedWorld();
  await api(workspace.ann, "POST", "/v1/tasks", {
    list: await createTaskList(workspace.ann),
    title: "Harbour permit",
  });
  await findMatches(workspace.ann, "harbour");
  await syncSearch(backend);
  await backend.finish({ endReason: "d1_invalid_query" });
  await syncSearch(backend);
  expect(await indexes()).toMatchObject([
    { status: "building", lastError: "sync failed: d1_invalid_query" },
  ]);
  expect(titles(await findMatches(workspace.ann, "harbour"))).toEqual(["Harbour permit"]);
  expect(backend.searched).toEqual([]);
  backend.now += RETRY_MS;
  expect(await syncSearch(backend)).toMatchObject({ synced: 1 });
  await backend.finish({ failedItems: 2 });
  await syncSearch(backend);
  expect(await indexes()).toMatchObject([
    { status: "ready", lastError: "2 items could not be indexed" },
  ]);

  backend.now += CHECK_MS;
  await backend.scheduled();
  await syncSearch(backend);
  expect(await indexes()).toMatchObject([{ status: "ready", lastError: "" }]);
});

it("never shows removed text, and finds new text after the next sync", async ({ backend }) => {
  const workspace = await seedWorld();
  const taskList = await createTaskList(workspace.ann);
  const task = searchOutput.resourceId(
    await api(workspace.ann, "POST", "/v1/tasks", {
      list: taskList,
      title: "Supplier call",
      notes: "The password is hunter2",
    }),
    "task",
  );
  const id = await database(workspace.ann, "Orders");
  const row = await addRow(workspace.ann, id, { title__text: "Freight dispute" });
  await findMatches(workspace.ann, "hunter2");
  await findMatches(workspace.ann, "freight", `&scope=table/${id}/requests`);
  await firstSync(backend);
  expect(titles(await findMatches(workspace.ann, "hunter2"))).toEqual(["Supplier call"]);

  await api(workspace.ann, "PATCH", `/v1/tasks/${task}`, { notes: "Moved to the vault" });
  await api(workspace.ann, "PATCH", `/v1/databases/${id}/tables/requests/rows/${row.id}`, {
    data: { title__text: "Customs delay" },
    version: row.version,
  });
  expect((await findMatches(workspace.ann, "hunter2")).data.results).toEqual([]);
  expect(
    (await findMatches(workspace.ann, "freight", `&scope=table/${id}/requests`)).data.results,
  ).toEqual([]);
  expect(JSON.stringify((await findMatches(workspace.ann, "supplier")).data)).not.toContain(
    "hunter2",
  );

  await backend.scheduled();
  expect(titles(await findMatches(workspace.ann, "vault"))).toEqual(["Supplier call"]);
  expect(
    titles(await findMatches(workspace.ann, "customs", `&scope=table/${id}/requests`)),
  ).toEqual(["Customs delay"]);

  await api(workspace.ann, "DELETE", `/v1/tasks/${task}`);
  expect((await findMatches(workspace.ann, "vault")).data.results).toEqual([]);
});

it("hides a stale semantic result without any query word in it", async ({ backend }) => {
  const workspace = await seedWorld();
  const task = searchOutput.resourceId(
    await api(workspace.ann, "POST", "/v1/tasks", {
      list: await createTaskList(workspace.ann),
      title: "Train operators",
      notes: "Material handling",
    }),
    "task",
  );
  await findMatches(workspace.ann, "operators");
  await firstSync(backend);
  const hits = await backend.search({
    instances: [...backend.specs.keys()],
    query: "operators",
    limit: 5,
  });
  vi.spyOn(backend, "search").mockResolvedValue(hits);
  expect(titles(await findMatches(workspace.ann, "forklift certificate"))).toEqual([
    "Train operators",
  ]);
  // Keep the old version distinct even on clocks with millisecond resolution.
  const first = searchOutput.required(hits[0]);
  first.at = searchOutput.required(first.at) - 1;
  await api(workspace.ann, "PATCH", `/v1/tasks/${task}`, { notes: "Completely unrelated" });
  expect(titles(await findMatches(workspace.ann, "forklift certificate"))).toEqual([]);
});

it("drops a revoked grant on the next query, for that identity only", async ({ backend }) => {
  const workspace = await seedWorld();
  const shared = searchOutput.resourceId(
    await api(workspace.ann, "POST", "/v1/drives", { name: "Legal" }),
    "drive",
  );
  await upload(workspace.ann, shared, {
    name: "contract.txt",
    text: "Renewal terms for the lease",
  });
  const grant = searchOutput.resourceId(
    await api(workspace.ann, "PUT", `/v1/drives/${shared}/grants`, {
      subjectType: "agent",
      subjectId: workspace.bob.id,
      role: "viewer",
    }),
    "grant",
  );
  await findMatches(workspace.ann, "lease");
  await firstSync(backend);
  expect(titles(await findMatches(workspace.bob, "lease", "&scope=drive"))).toEqual([
    "contract.txt",
  ]);
  await api(workspace.ann, "DELETE", `/v1/drives/${shared}/grants/${grant}`);
  expect((await findMatches(workspace.bob, "lease")).data.results).toEqual([]);
  expect(titles(await findMatches(workspace.ann, "lease"))).toEqual(["contract.txt"]);
});
