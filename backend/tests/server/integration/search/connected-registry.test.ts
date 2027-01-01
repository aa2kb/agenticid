import { searchEvents, searchIndexes } from "@schema";
import { afterEach, expect, it as base, vi } from "vitest";
import { db } from "void/db";

import { testEnv } from "../../../support/clerk";
import { searchOutput } from "../../../support/search-output";
import { api, seedWorld } from "../../../support/teams-world";
import { connectedFixtures } from "./connected-fixtures";
import { installConnectedSearch } from "./install-connected-search";
import { upload } from "./upload";

const { privateDrive, findMatches } = searchOutput;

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

it("serves the ready records index in maintenance without any writes", async ({ backend }) => {
  const workspace = await seedWorld();
  const title = "Quarterly invoice review";
  await api(workspace.ann, "POST", "/v1/tasks", {
    list: await createTaskList(workspace.ann),
    title,
  });
  await findMatches(workspace.ann, "invoice");
  await firstSync(backend);
  const registry = await indexes();
  const events = async (): Promise<(typeof searchEvents.$inferSelect)[]> =>
    db.select().from(searchEvents);
  const original = await events();
  const state: typeof testEnv & { CUTOVER_READ_ONLY?: string } = testEnv;
  state.CUTOVER_READ_ONLY = "on";
  try {
    expect(titles(await findMatches(workspace.ann, "invoice"))).toEqual([title]);
    expect(backend.searched.length).toBeGreaterThan(0);
    expect(await indexes()).toEqual(registry);
    expect(await events()).toEqual(original);
  } finally {
    delete state.CUTOVER_READ_ONLY;
  }
  await findMatches(workspace.ann, "invoice");
  expect(await events()).toHaveLength(original.length + 1);
});

it("is made by the job, and the built-in matcher answers until then", async ({ backend }) => {
  const workspace = await seedWorld();
  await api(workspace.ann, "POST", "/v1/tasks", {
    list: await createTaskList(workspace.ann),
    title: "Quarterly invoice review",
  });
  await upload(workspace.ann, await privateDrive(workspace.ann), {
    name: "terms.txt",
    text: "invoice payment terms",
  });
  expect(titles(await findMatches(workspace.ann, "invoice"))).toEqual([
    "Quarterly invoice review",
    "terms.txt",
  ]);
  expect(backend.specs.size).toBe(0);
  expect(backend.searched).toEqual([]);

  expect(await syncSearch(backend)).toMatchObject({ enabled: true, created: 2 });
  expect([...backend.specs.values()].map((s) => s.kind).toSorted()).toEqual(["drive", "records"]);
  expect((await indexes()).every((i) => i.status === "building")).toBe(true);
  expect(titles(await findMatches(workspace.ann, "invoice"))).toEqual([
    "Quarterly invoice review",
    "terms.txt",
  ]);
  expect(backend.searched).toEqual([]);

  await backend.finish();
  expect(await syncSearch(backend)).toMatchObject({ ready: 2 });
  expect(titles(await findMatches(workspace.ann, "invoice"))).toEqual([
    "Quarterly invoice review",
    "terms.txt",
  ]);
  expect(backend.searched.length).toBeGreaterThan(0);
});

it("finds a drive file by its name, only for those who may open it", async ({ backend }) => {
  const workspace = await seedWorld();
  await upload(workspace.ann, await privateDrive(workspace.ann), {
    name: "harbour-tariff.txt",
    text: "fees per metre",
  });
  await findMatches(workspace.ann, "harbour");
  await firstSync(backend);
  expect(titles(await findMatches(workspace.ann, "harbour tariff"))).toEqual([
    "harbour-tariff.txt",
  ]);
  expect((await findMatches(workspace.cy, "harbour tariff")).data.results).toEqual([]);
});

it("gets a new instance when its index was made another way, so an instance documents were uploaded to is never used", async () => {
  const workspace = await seedWorld();
  await api(workspace.ann, "POST", "/v1/tasks", {
    list: await createTaskList(workspace.ann),
    title: "Old pilot",
  });
  await findMatches(workspace.ann, "pilot");
  await db
    .update(searchIndexes)
    .set({ signature: "push-records-v1", instance: "ix-uploaded-to", status: "ready" });
  await findMatches(workspace.ann, "pilot");
  const [row] = await indexes();
  expect(searchOutput.required(row).signature).toBe("src-records-v1");
  expect(searchOutput.required(row).instance).not.toBe("ix-uploaded-to");
});

it("keeps a table's instance when the table gets another text column", async ({ backend }) => {
  const workspace = await seedWorld();
  const id = await database(workspace.ann, "Orders");
  await addRow(workspace.ann, id, { title__text: "Freight" });
  await findMatches(workspace.ann, "freight", `&scope=table/${id}/requests`);
  await firstSync(backend);
  const before = searchOutput.required((await indexes()).find((i) => i.kind === "table"));
  await api(workspace.ann, "POST", `/v1/databases/${id}/tables/requests/fields`, {
    name: "note",
    type: "long_text",
  });
  await findMatches(workspace.ann, "freight", `&scope=table/${id}/requests`);
  const after = searchOutput.required((await indexes()).find((i) => i.kind === "table"));
  expect(after.instance).toBe(before.instance);
  expect(after.signature).not.toBe(before.signature);
  expect(after.status).toBe("pending");
  await firstSync(backend);
  const spec = searchOutput.required(backend.specs.get(after.instance));
  expect(spec.kind).toBe("table");
  if (spec.kind !== "table") throw new Error("Expected a table source");
  expect(spec.columns).toHaveLength(2);
});
