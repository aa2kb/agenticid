import { expect, it as base, vi } from "vitest";

import { searchOutput } from "../../../support/search-output";
import { api } from "../../../support/teams-world";
import { installLocalSearch } from "./install-local-search";
import { localFixtures } from "./local-fixtures";
import { upload } from "./upload";

const { privateDrive, findMatches } = searchOutput;

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/storage", async () => (await import("../../../support/storage")).voidStorageMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());
vi.mock("@/server/clerk-orgs", () => ({ memberClerkIds: async () => [] }));

const it = base.extend("backend", { auto: true }, installLocalSearch);

const { refs, titles, sharedDrive, database, addRow, world } = localFixtures;

it("shows two agents only their own private files, tasks and databases", async () => {
  const { workspace, task } = await world();
  const mine = await privateDrive(workspace.ann);
  const file = await upload(workspace.ann, mine, {
    name: "salary-plan.txt",
    text: "Salary changes for the next quarter",
  });
  const db = await database(workspace.ann, "People");
  await addRow(workspace.ann, db, { title__text: "Salary review for the team" });
  expect(refs(await findMatches(workspace.ann, "salary"))).toHaveLength(2);
  const cy = await findMatches(workspace.cy, "salary");
  expect(cy.data.results).toEqual([]);
  expect(JSON.stringify(cy.data)).not.toMatch(/salary-plan|People/i);
  expect(refs(await findMatches(workspace.cy, "invoice"))).not.toContain(`task/${task}`);
  expect(refs(await findMatches(workspace.ann, "invoice"))).toContain(`task/${task}`);
  expect(refs(await findMatches(workspace.cy, "salary"))).not.toContain(`file/${file}`);
});

it("follows grants: a shared drive and a database reach exactly the agents they are shared with", async () => {
  const { workspace } = await world();
  const drive = await sharedDrive(workspace.ann, "Legal");
  const file = await upload(workspace.ann, drive, {
    name: "contract.txt",
    text: "Contract renewal terms for the supplier",
  });
  const db = await database(workspace.ann, "Contracts");
  const row = await addRow(workspace.ann, db, { title__text: "Contract with the supplier" });
  expect(refs(await findMatches(workspace.bob, "contract"))).toEqual([]);

  await api(workspace.ann, "PUT", `/v1/drives/${drive}/grants`, {
    subjectType: "agent",
    subjectId: workspace.bob.id,
    role: "viewer",
  });
  await api(workspace.ann, "POST", `/v1/databases/${db}/grants`, {
    subjectType: "agent",
    subjectId: workspace.bob.id,
    role: "viewer",
  });
  const bob = await findMatches(workspace.bob, "contract");
  expect(refs(bob)).toEqual(expect.arrayContaining([`file/${file}`, `row/${db}/requests/${row}`]));
  expect(refs(await findMatches(workspace.cy, "contract"))).toEqual([]);
});

it("drops a revoked grant on the next query, before the index syncs", async ({ backend }) => {
  const { workspace } = await world();
  const drive = await sharedDrive(workspace.ann, "Legal");
  await upload(workspace.ann, drive, { name: "contract.txt", text: "Contract renewal terms" });
  const db = await database(workspace.ann, "Contracts");
  await addRow(workspace.ann, db, { title__text: "Contract with the supplier" });
  const dg = searchOutput.resourceId(
    await api(workspace.ann, "PUT", `/v1/drives/${drive}/grants`, {
      subjectType: "agent",
      subjectId: workspace.bob.id,
      role: "viewer",
    }),
    "grant",
  );
  const bg = searchOutput.resourceId(
    await api(workspace.ann, "POST", `/v1/databases/${db}/grants`, {
      subjectType: "agent",
      subjectId: workspace.bob.id,
      role: "viewer",
    }),
    "grant",
  );
  expect(
    refs(await findMatches(workspace.bob, "contract", "&scope=drive")).length +
      refs(await findMatches(workspace.bob, "contract", `&scope=table/${db}/requests`)).length,
  ).toBe(2);

  backend.pause(); // the reindex has not happened yet: the index still lists both
  expect(
    (await api(workspace.ann, "DELETE", `/v1/drives/${drive}/grants/${dg}`)).status,
  ).toBeLessThan(300);
  expect(refs(await findMatches(workspace.bob, "contract", "&scope=drive"))).toEqual([]);
  expect(
    (await api(workspace.ann, "DELETE", `/v1/databases/${db}/grants/${bg}`)).status,
  ).toBeLessThan(300);
  const after = await findMatches(workspace.bob, "contract");
  expect(after.data.results).toEqual([]);
  expect(refs(await findMatches(workspace.ann, "contract"))).toHaveLength(2); // the owner is unaffected
});

it("drops a deleted or archived item on the next query during sync lag", async ({ backend }) => {
  const { workspace, task } = await world();
  const db = await database(workspace.ann, "Orders");
  const row = await addRow(workspace.ann, db, { title__text: "Invoice dispute" });
  expect(refs(await findMatches(workspace.ann, "invoice"))).toHaveLength(2);
  backend.pause();
  await api(workspace.ann, "POST", `/v1/databases/${db}/tables/requests/rows/${row}/archive`);
  expect(refs(await findMatches(workspace.ann, "invoice"))).toEqual([`task/${task}`]);
  await api(workspace.ann, "DELETE", `/v1/tasks/${task}`);
  expect((await findMatches(workspace.ann, "invoice")).data.results).toEqual([]);
});

it("finds new content after the index syncs, and reports the lag", async ({ backend }) => {
  const { workspace } = await world();
  const drive = await privateDrive(workspace.ann);
  await upload(workspace.ann, drive, { name: "first.txt", text: "alpha notes" });
  backend.pause();
  await upload(workspace.ann, drive, { name: "second.txt", text: "alpha minutes" });
  expect(titles(await findMatches(workspace.ann, "alpha"))).toEqual(["first.txt"]); // not indexed yet: lag, nothing is leaked
  backend.resume();
  for (const instance of backend.instances()) await backend.sync(instance);
  expect(titles(await findMatches(workspace.ann, "alpha")).toSorted()).toEqual([
    "first.txt",
    "second.txt",
  ]);
});
