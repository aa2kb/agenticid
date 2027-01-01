import { afterEach, expect, it as base, vi } from "vitest";

import { actorForKey } from "@/server/keys/actor";
import { consoleSearch } from "@/server/search/console";
import { callerForActor } from "@/server/teams/caller";

import type { ConnectedDouble } from "../../../support/connected-backend";
import { searchOutput } from "../../../support/search-output";
import { cli, seedWorld } from "../../../support/teams-world";
import type { World } from "../../../support/teams-world";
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
const { database, addRow, firstSync } = connectedFixtures;
async function seedEvidence(
  backend: ConnectedDouble,
): Promise<{ workspace: World; file: string; rowRef: string }> {
  const workspace = await seedWorld();
  const drive = await privateDrive(workspace.ann);
  const file = await upload(workspace.ann, drive, {
    name: "Receipt-48153.txt",
    text: "Delivery tracking ABC19375",
  });
  const dbId = await database(workspace.ann, "Orders");
  const row = await addRow(workspace.ann, dbId, { title__text: "Test River Wren 812549" });
  await findMatches(workspace.ann, "wren");
  await firstSync(backend);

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
  const rowRef = `row/${dbId}/requests/${row.id}`;
  return { workspace, file, rowRef };
}
it("requires literal evidence for numbers and codes in every client", async ({ backend }) => {
  const { workspace, file, rowRef } = await seedEvidence(backend);
  const actor = searchOutput.required(await actorForKey(`Bearer ${workspace.ann.key}`));
  const caller = {
    ...callerForActor(actor),
    actorType: "member" as const,
    actorId: "test-user",
    agentId: null,
    admin: true,
    readAll: true,
  };
  for (const query of ["8372019490268416372", "zzunmatched7819"]) {
    const apiPage = await findMatches(workspace.ann, query);
    expect(apiPage.status).toBe(200);
    expect(apiPage.data).toMatchObject({ query, scope: { value: "all" }, results: [], next: null });
    expect((await cli(workspace.ann, "search", query)).data).toEqual(apiPage.data);
    const res = await consoleSearch(new Request(`https://app.test/api/search?query=${query}`), {
      actor: { ...actor, userId: caller.actorId },
      caller,
    });
    expect(await res.json()).toEqual(apiPage.data);
  }
  expect((await findMatches(workspace.ann, "in:drive abc19375")).data.results).toMatchObject([
    { ref: `file/${file}` },
  ]);
  expect((await findMatches(workspace.ann, "in:databases abc19375")).data.results).toEqual([]);
  expect(
    (await findMatches(workspace.ann, "Which parcel arrived in 2025?")).data.results,
  ).toContainEqual(expect.objectContaining({ ref: `file/${file}` }));
  expect((await findMatches(workspace.ann, "812549")).data.results).toMatchObject([
    { ref: rowRef },
  ]);
  expect((await findMatches(workspace.ann, "abc19375")).data.results).toMatchObject([
    { ref: `file/${file}`, snippet: "Delivery tracking ABC19375" },
  ]);
  expect((await findMatches(workspace.ann, "48153")).data.results).toMatchObject([
    { ref: `file/${file}` },
  ]);
  expect((await findMatches(workspace.ann, "Test River Wren")).data.results).toContainEqual(
    expect.objectContaining({ ref: rowRef }),
  );
});
