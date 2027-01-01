import { describe, expect, it as base, vi } from "vitest";

import { request } from "../../../support/app";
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

const { refs, titles, database, addRow, world } = localFixtures;
async function seedInvoice(): Promise<{
  workspace: World;
  task: string;
  file: string;
  db: string;
  row: string;
}> {
  const { workspace, task } = await world();
  const drive = await privateDrive(workspace.ann);
  const folder = searchOutput.resourceId(
    await api(workspace.ann, "POST", `/v1/drives/${drive}/folders`, { name: "Finance" }),
    "node",
  );
  const file = await upload(workspace.ann, drive, {
    name: "march-invoice.txt",
    text: "The March invoice was paid late by the supplier",
    parent: folder,
  });
  const db = await database(workspace.ann, "Orders");
  const row = await addRow(workspace.ann, db, {
    title__text: "Invoice dispute with the supplier",
  });
  await api(workspace.ann, "POST", "/v1/calendar/events", {
    title: "Invoice review",
    start: "2026-12-14T09:00:00+04:00",
    end: "2026-12-14T09:30:00+04:00",
  });

  return { workspace, task, file, db, row };
}
it("finds a task, a file, a row and an event with a permanent link, a safe snippet, the parent path and the type", async () => {
  const { workspace, task, file, db, row } = await seedInvoice();
  const out = await findMatches(workspace.ann, "invoice");
  expect(out.status).toBe(200);
  expect(out.data).toMatchObject({
    query: "invoice",
    scope: { value: "all", label: "All sources" },
    next: null,
  });
  expect(refs(out)).toEqual(
    expect.arrayContaining([`task/${task}`, `file/${file}`, `row/${db}/requests/${row}`]),
  );
  expect(out.data.results.map((r: { kind: string }) => r.kind)).toEqual(
    expect.arrayContaining(["task", "file", "row", "event"]),
  );

  const hit = searchOutput.required(
    out.data.results.find((r: { ref: string }) => r.ref === `file/${file}`),
  );
  expect(hit).toMatchObject({
    kind: "file",
    title: "march-invoice.txt",
    url: `https://app.agenticid.cloud/items/file/${file}`,
  });
  expect(hit.snippet.toLowerCase()).toContain("invoice");
  expect(hit.snippet.length).toBeLessThanOrEqual(220);
  expect(hit.path.map((p: { label: string }) => p.label)).toContain("Finance");
  expect(hit.typeLabel).toBeTypeOf("string");
  // Every link opens the item for the same asker.
  for (const result of out.data.results) {
    expect(
      (await api(workspace.ann, "GET", `/v1/items/resolve?ref=${encodeURIComponent(result.url)}`))
        .status,
    ).toBe(200);
  }
});

it("matches by meaning as well as by keyword", async () => {
  const { workspace } = await world();
  const drive = await privateDrive(workspace.ann);
  await upload(workspace.ann, drive, { name: "bill.txt", text: "The bill for the office rent" });
  expect(titles(await findMatches(workspace.ann, "invoice"))).toContain("bill.txt");
});

it("answers an empty list, never an error, when nothing matches, and asks for a query", async () => {
  const { workspace } = await world();
  const none = await findMatches(workspace.ann, "zebra");
  expect(none.status).toBe(200);
  expect(none.data).toMatchObject({ results: [], next: null });
  expect((await api(workspace.ann, "GET", "/v1/search?query=in:drive")).code).toBe(
    "invalid_request",
  );
  expect((await api(workspace.ann, "GET", "/v1/search")).status).toBe(400);
});

it("needs a key", async () => {
  expect((await request("/v1/search?query=x")).status).toBe(401);
});

describe("table fields", () => {
  it("matches and shows only text fields: numbers, archived fields and other columns stay out", async () => {
    const { workspace } = await world();
    const db = await database(workspace.ann, "Staff", [
      { name: "title", type: "short_text" },
      { name: "budget", type: "integer" },
      { name: "notes", type: "long_text" },
    ]);
    const row = await addRow(workspace.ann, db, {
      title__text: "Hiring plan",
      budget__integer: 987_654,
      notes__longtext: "rhubarb strategy",
    });
    expect(refs(await findMatches(workspace.ann, "rhubarb"))).toEqual([
      `row/${db}/requests/${row}`,
    ]);
    expect(refs(await findMatches(workspace.ann, "987654"))).toEqual([]);
    const archived = await api(
      workspace.ann,
      "POST",
      `/v1/databases/${db}/tables/requests/fields/notes__longtext/archive`,
    );
    expect(archived.status).toBeLessThan(300);
    const after = await findMatches(workspace.ann, "rhubarb");
    expect(after.data.results).toEqual([]);
    const hiring = await findMatches(workspace.ann, "hiring");
    expect(JSON.stringify(hiring.data)).not.toMatch(/rhubarb|987654/);
  });
});
