import { expect, it as base, vi } from "vitest";

import { searchOutput } from "../../../support/search-output";
import { api } from "../../../support/teams-world";
import type { World } from "../../../support/teams-world";
import { installLocalSearch } from "./install-local-search";
import { localFixtures } from "./local-fixtures";
import { upload } from "./upload";

const { privateDrive, findMatches } = searchOutput;

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/storage", async () => (await import("../../../support/storage")).voidStorageMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());
vi.mock("@/server/clerk-orgs", () => ({ memberClerkIds: async () => [] }));

const it = base.extend("backend", { auto: true }, installLocalSearch);

const { refs, titles, sharedDrive, world } = localFixtures;
async function many(workspace: World, count: number): Promise<string[]> {
  const ids: string[] = [];
  for (let i = 0; i < count; i++) {
    const drive = await sharedDrive(workspace.ann, `Drive ${i}`);
    ids.push(
      await upload(workspace.ann, drive, {
        name: `report-${i}.txt`,
        text: `report number number ${i}`,
      }),
    );
  }
  return ids;
}

it("asks for at most 10 instances at a time and merges the batches", async ({ backend }) => {
  const { workspace } = await world();
  const files = await many(workspace, 12);
  backend.calls.length = 0;
  const out = await findMatches(workspace.ann, "report number", "&limit=50");
  expect(out.data.results).toHaveLength(12);
  expect(new Set(refs(out)).size).toBe(12);
  expect(refs(out)).toEqual(expect.arrayContaining(files.map((f) => `file/${f}`)));
  expect(backend.calls.length).toBeGreaterThan(1);
  expect(Math.max(...backend.calls.map((c) => c.instances))).toBeLessThanOrEqual(10);
});

it("pages with a cursor that stays coherent, and refuses a cursor from another search", async () => {
  const { workspace } = await world();
  await many(workspace, 12);
  const first = await findMatches(workspace.ann, "report number", "&limit=5");
  expect(first.data.results).toHaveLength(5);
  expect(searchOutput.required(first.data.next).length).toBeGreaterThan(0);
  const seen = [...refs(first)];
  let next = first.data.next;
  while (next) {
    const page = await findMatches(
      workspace.ann,
      "report number",
      `&limit=5&cursor=${encodeURIComponent(next)}`,
    );
    expect(page.status).toBe(200);
    seen.push(...refs(page));
    next = page.data.next;
  }
  expect(seen).toHaveLength(12);
  expect(new Set(seen).size).toBe(12);
  expect(seen).toEqual(refs(await findMatches(workspace.ann, "report number", "&limit=50")));

  const bad = await searchOutput.querySearch(
    workspace.ann,
    "report number",
    `&limit=5&cursor=${encodeURIComponent(searchOutput.required(first.data.next))}&scope=tasks`,
  );
  expect(bad.code).toBe("invalid_cursor");
  expect(
    (
      await searchOutput.querySearch(
        workspace.bob,
        "report number",
        `&cursor=${encodeURIComponent(searchOutput.required(first.data.next))}`,
      )
    ).code,
  ).toBe("invalid_cursor");
  expect(
    (await searchOutput.querySearch(workspace.ann, "report number", "&cursor=garbage")).code,
  ).toBe("invalid_cursor");
});

it("keeps the page full when it holds matches that are now closed", async ({ backend }) => {
  const { workspace } = await world();
  const drive = await sharedDrive(workspace.ann, "Shared");
  for (let i = 0; i < 6; i++) {
    await upload(workspace.ann, drive, { name: `memo-${i}.txt`, text: "memo text" });
  }
  const grant = searchOutput.resourceId(
    await api(workspace.ann, "PUT", `/v1/drives/${drive}/grants`, {
      subjectType: "agent",
      subjectId: workspace.bob.id,
      role: "viewer",
    }),
    "grant",
  );
  const mine = await privateDrive(workspace.bob);
  await upload(workspace.bob, mine, { name: "memo-own.txt", text: "memo text" });
  expect((await findMatches(workspace.bob, "memo", "&limit=3")).data.results).toHaveLength(3);
  backend.pause();
  await api(workspace.ann, "DELETE", `/v1/drives/${drive}/grants/${grant}`);
  const after = await findMatches(workspace.bob, "memo", "&limit=3");
  expect(titles(after)).toEqual(["memo-own.txt"]);
  expect(after.data.next).toBeNull();
});
