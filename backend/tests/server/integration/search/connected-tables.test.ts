import { searchIndexes } from "@schema";
import { afterEach, expect, it as base, vi } from "vitest";
import { db } from "void/db";

import { actorForKey } from "@/server/keys/actor";
import { consoleSearch } from "@/server/search/console";
import { callerForActor } from "@/server/teams/caller";

import { memoryD1 } from "../../../support/memory-d1";
import { searchOutput } from "../../../support/search-output";
import { installDatabases } from "../../../support/stores";
import { api, seedWorld } from "../../../support/teams-world";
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
const { titles, indexes, database, addRow, firstSync } = connectedFixtures;

it("reads a table once per hit group and renews the catalog interval", async ({ backend }) => {
  const store = memoryD1();
  const queries = vi.spyOn(store, "batch");
  installDatabases(store);
  const workspace = await seedWorld();
  const id = await database(workspace.ann, "Shipping");
  const expected = ["Freight east", "Freight north", "Freight west"];
  for (const title of expected) await addRow(workspace.ann, id, { title__text: title });
  const search = (): ReturnType<typeof findMatches> =>
    findMatches(workspace.ann, "freight", "&scope=databases");
  await search();
  await firstSync(backend);
  queries.mockClear();
  expect(titles(await search())).toEqual(expected);
  expect(queries.mock.calls.map(([, sql]) => sql.length)).toEqual([3, 1]);

  await db.update(searchIndexes).set({ updatedAt: new Date(0) });
  queries.mockClear();
  await findMatches(workspace.ann, "nomatches", "&scope=databases");
  await findMatches(workspace.ann, "nomatches", "&scope=databases");
  expect(queries).toHaveBeenCalledTimes(1);
  await api(workspace.ann, "POST", `/v1/databases/${id}/tables/requests/fields`, {
    name: "note",
    type: "long_text",
  });
  queries.mockClear();
  await findMatches(workspace.ann, "nomatches", "&scope=databases");
  expect(queries.mock.calls.some(([, statements]) => statements.length === 3)).toBe(true);
});

it("rechecks the grant after retrieval, before reading customer rows", async ({ backend }) => {
  const store = memoryD1();
  const queries = vi.spyOn(store, "batch");
  installDatabases(store);
  const workspace = await seedWorld();
  const id = await database(workspace.ann, "Shipping");
  for (const title of ["Freight east", "Freight west"]) {
    await addRow(workspace.ann, id, { title__text: title });
  }
  const grant = await api(workspace.ann, "POST", `/v1/databases/${id}/grants`, {
    subjectType: "agent",
    subjectId: workspace.bob.id,
    role: "viewer",
  });
  const search = (): ReturnType<typeof findMatches> =>
    findMatches(workspace.bob, "freight", "&scope=databases");
  await search();
  await firstSync(backend);
  expect(titles(await search())).toEqual(["Freight east", "Freight west"]);
  const original = backend.search.bind(backend);
  backend.search = async (input) => {
    const hits = await original(input);
    if (input.instances.some((instance) => backend.specs.get(instance)?.kind === "table")) {
      const revoke = await api(
        workspace.ann,
        "DELETE",
        `/v1/databases/${id}/grants/${searchOutput.resourceId(grant, "grant")}`,
      );
      expect(revoke.status).toBeLessThan(300);
      queries.mockClear();
    }
    return hits;
  };
  expect(titles(await search())).toEqual([]);
  expect(queries).not.toHaveBeenCalled();
});

it("logs only phase durations and keeps stale semantic rows out", async ({ backend }) => {
  const workspace = await seedWorld();
  const id = await database(workspace.ann, "Shipping");
  const row = await addRow(workspace.ann, id, { title__text: "Freight east" });
  await findMatches(workspace.ann, "freight");
  await firstSync(backend);
  const instance = searchOutput.required(
    (await indexes()).find((i) => i.kind === "table"),
  ).instance;
  const original = backend.search.bind(backend);
  const hits = await original({ instances: [instance], query: "freight", limit: 10 });
  expect(hits).toHaveLength(1);
  backend.search = async (input) => (input.instances.includes(instance) ? hits : []);
  const actor = searchOutput.required(await actorForKey(`Bearer ${workspace.ann.key}`));
  const caller = {
    ...callerForActor(actor),
    actorType: "member" as const,
    actorId: "test-user",
    agentId: null,
    admin: true,
    readAll: true,
  };
  const search = (): ReturnType<typeof consoleSearch> =>
    consoleSearch(new Request("https://app.test/api/search?query=cargo"), {
      actor: { ...actor, userId: caller.actorId },
      caller,
    });
  const log = vi.spyOn(console, "info").mockImplementation(() => {});
  expect(await (await search()).json()).toMatchObject({ results: [{ title: "Freight east" }] });
  const duration: unknown = expect.any(Number);
  const lines = log.mock.calls.map(([line]): unknown => JSON.parse(String(line)));
  expect(lines).toEqual([
    expect.objectContaining({
      msg: "Search timing",
      event: "search_timing",
      prepareMs: duration,
      retrieveMs: duration,
      aiMs: duration,
      verifyMs: duration,
      auditMs: duration,
    }),
  ]);
  await api(workspace.ann, "PATCH", `/v1/databases/${id}/tables/requests/rows/${row.id}`, {
    data: { title__text: "Replacement" },
    version: row.version,
  });
  expect(await (await search()).json()).toMatchObject({ results: [] });
});
