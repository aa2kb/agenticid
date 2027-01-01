import { z } from "@hono/zod-openapi";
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

const { refs, database, addRow, world } = localFixtures;

it("limits the search to an area or to one location, and an `in:` typed in the box does the same", async () => {
  const { workspace, task, list } = await world();
  const drive = await privateDrive(workspace.ann);
  const file = await upload(workspace.ann, drive, {
    name: "invoice-scan.txt",
    text: "invoice scan",
  });
  const db = await database(workspace.ann, "Orders");
  await addRow(workspace.ann, db, { title__text: "Invoice dispute" });

  expect(refs(await findMatches(workspace.ann, "invoice", "&scope=tasks"))).toEqual([
    `task/${task}`,
  ]);
  expect(refs(await findMatches(workspace.ann, "invoice", "&scope=drive"))).toEqual([
    `file/${file}`,
  ]);
  expect(
    refs(await findMatches(workspace.ann, "invoice", "&scope=databases")).every((reference) =>
      reference.startsWith("row/"),
    ),
  ).toBe(true);
  expect((await findMatches(workspace.ann, "invoice", "&scope=tasks")).data.scope).toEqual({
    value: "tasks",
    label: "Tasks",
  });
  expect(refs(await findMatches(workspace.ann, "invoice in:tasks"))).toEqual([`task/${task}`]);
  expect(
    refs(
      await findMatches(workspace.ann, "invoice", `&scope=${encodeURIComponent(`list/${list}`)}`),
    ),
  ).toEqual([`task/${task}`]);
  expect(
    refs(
      await findMatches(workspace.ann, "invoice", `&scope=${encodeURIComponent(`drive/${drive}`)}`),
    ),
  ).toEqual([`file/${file}`]);
  expect(
    refs(
      await findMatches(
        workspace.ann,
        "invoice",
        `&scope=${encodeURIComponent(`table/${db}/requests`)}`,
      ),
    ),
  ).toHaveLength(1);
  // The scope parameter wins over a typed one.
  expect(refs(await findMatches(workspace.ann, "invoice in:drive", "&scope=tasks"))).toEqual([
    `task/${task}`,
  ]);
});

it("answers the same 404 for a location you may not open and one that does not exist", async () => {
  const { workspace } = await world();
  const mine = await privateDrive(workspace.ann);
  const hidden = await searchOutput.querySearch(
    workspace.cy,
    "invoice",
    `&scope=${encodeURIComponent(`drive/${mine}`)}`,
  );
  const missing = await searchOutput.querySearch(
    workspace.cy,
    "invoice",
    `&scope=${encodeURIComponent("drive/nd_doesnotexist")}`,
  );
  expect(hidden.status).toBe(404);
  expect(hidden.data).toEqual(missing.data);
  expect(hidden.code).toBe("scope_not_found");
  expect((await searchOutput.querySearch(workspace.ann, "x", "&scope=nonsense")).code).toBe(
    "invalid_scope",
  );
  expect(
    (
      await searchOutput.querySearch(
        workspace.ann,
        "x",
        `&scope=${encodeURIComponent("task/tk_abc")}`,
      )
    ).code,
  ).toBe("invalid_scope");
});

it("records that a search happened, never what was searched for or found, and shows it only to the agent and operators", async () => {
  const { workspace } = await world();
  await findMatches(workspace.ann, "secretive merger plans", "&scope=drive");
  await searchOutput.querySearch(
    workspace.ann,
    "secretive merger plans",
    `&scope=drive&cursor=${encodeURIComponent("x")}`,
  ); // a bad cursor is not a search
  const own = await api(
    workspace.ann,
    "GET",
    `/v1/agents/${workspace.ann.id}/activity?type=search`,
  );
  expect(own.status).toBe(200);
  expect(searchOutput.feed(own)).toHaveLength(1);
  expect(searchOutput.feed(own)[0]).toMatchObject({
    type: "search",
    action: "searched",
    title: "Searched Drive",
    detail: { scope: "Drive", via: "api" },
  });
  expect(JSON.stringify(own.data)).not.toMatch(/secretive|merger/i);
  expect(
    searchOutput.profile(await api(workspace.ann, "GET", `/v1/agents/${workspace.ann.id}/profile`)),
  ).toBe(1);
  const all = await api(workspace.ann, "GET", `/v1/agents/${workspace.ann.id}/activity`);
  expect(searchOutput.feed(all).some((e: { type: string }) => e.type === "search")).toBe(true);
  // Another agent sees nothing of it.
  const other = await api(
    workspace.bob,
    "GET",
    `/v1/agents/${workspace.ann.id}/activity?type=search`,
  );
  expect(
    z.object({ events: z.array(z.unknown()).nullish() }).parse(other.data).events ?? [],
  ).toHaveLength(0);
  expect(
    searchOutput.profile(await api(workspace.bob, "GET", `/v1/agents/${workspace.ann.id}/profile`)),
  ).toBe(0);
});

it("records one event per search, not one per page", async () => {
  const { workspace } = await world();
  const drive = await privateDrive(workspace.ann);
  for (let i = 0; i < 4; i++) {
    await upload(workspace.ann, drive, { name: `note-${i}.txt`, text: "note text" });
  }
  const first = await findMatches(workspace.ann, "note", "&limit=2");
  await findMatches(
    workspace.ann,
    "note",
    `&limit=2&cursor=${encodeURIComponent(searchOutput.required(first.data.next))}`,
  );
  expect(
    searchOutput.profile(await api(workspace.ann, "GET", `/v1/agents/${workspace.ann.id}/profile`)),
  ).toBe(1);
});
