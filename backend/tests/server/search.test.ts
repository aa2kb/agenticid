/**
 * Workspace search (issue #195): what it finds, who it finds it for, and what it never shows. The backend is the local one
 * (the same interface as Cloudflare AI Search), so the permission code runs end to end. `pause()` freezes an index to reproduce
 * the lag between a change and the next sync: a revoked or deleted item must be gone on the next query even then.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useStore as useDatabases } from "@/server/databases/store";
import { memoryStore, useStore as useDrive } from "@/server/drive/store";
import { useBackend } from "@/server/search/backend";
import { collectLocal } from "@/server/search/collect";
import { localBackend } from "@/server/search/local";
import type { LocalBackend } from "@/server/search/local";

import { request } from "../support/app";
import { memoryD1 } from "../support/memory-d1";
import { api, seedWorld } from "../support/teams-world";
import type { Person, World } from "../support/teams-world";

vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());
vi.mock("void/storage", async () => (await import("../support/storage")).voidStorageMock());
vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());
vi.mock("@/server/clerk-orgs", () => ({ memberClerkIds: async () => [] }));

let backend: LocalBackend;
beforeEach(() => {
  useDatabases(memoryD1());
  useDrive(memoryStore());
  backend = localBackend(collectLocal, 0);
  useBackend(backend);
});

const find = (who: Person, query: string, extra = "") =>
  api(who, "GET", `/v1/search?query=${encodeURIComponent(query)}${extra}`);
const refs = (out: { data: { results: { ref: string }[] } }) => out.data.results.map((r) => r.ref);
const titles = (out: { data: { results: { title: string }[] } }) =>
  out.data.results.map((r) => r.title);
const upload = async (
  who: Person,
  driveId: string,
  name: string,
  text: string,
  parent?: string,
) => {
  const r = await request(
    `/v1/drives/${driveId}/files?name=${encodeURIComponent(name)}${parent ? `&parent=${parent}` : ""}`,
    { bearer: who.key, method: "POST", body: text, headers: { "content-type": "text/plain" } },
  );
  return ((await r.json()) as { node: { id: string } }).node.id;
};
const privateDrive = async (who: Person) =>
  ((await api(who, "GET", "/v1/drives")).data.drives as { id: string; kind: string }[]).find(
    (d) => d.kind === "private",
  )!.id;
const sharedDrive = async (who: Person, name: string) =>
  (await api(who, "POST", "/v1/drives", { name })).data.drive.id as string;
const database = async (
  who: Person,
  name: string,
  fields: { name: string; type: string }[] = [{ name: "title", type: "short_text" }],
) => {
  const id = (await api(who, "POST", "/v1/databases", { name })).data.database.id as string;
  await api(who, "POST", `/v1/databases/${id}/tables`, { key: "requests", fields });
  return id;
};
const addRow = async (who: Person, id: string, data: Record<string, unknown>) =>
  (await api(who, "POST", `/v1/databases/${id}/tables/requests/rows`, { data })).data.row
    .id as string;

async function world() {
  const w = await seedWorld();
  const list = (await api(w.ann, "POST", "/v1/tasks/lists", { name: "Launch" })).data.list
    .id as string;
  const task = (
    await api(w.ann, "POST", "/v1/tasks", { list, title: "Prepare the quarterly invoice summary" })
  ).data.task.id as string;
  return { w, list, task };
}

describe("what search finds", () => {
  it("finds a task, a file, a row and an event with a permanent link, a safe snippet, the parent path and the type", async () => {
    const { w, task } = await world();
    const drive = await privateDrive(w.ann);
    const folder = (await api(w.ann, "POST", `/v1/drives/${drive}/folders`, { name: "Finance" }))
      .data.node.id as string;
    const file = await upload(
      w.ann,
      drive,
      "march-invoice.txt",
      "The March invoice was paid late by the supplier",
      folder,
    );
    const db = await database(w.ann, "Orders");
    const row = await addRow(w.ann, db, { title__text: "Invoice dispute with the supplier" });
    await api(w.ann, "POST", "/v1/calendar/events", {
      title: "Invoice review",
      start: "2026-12-14T09:00:00+04:00",
      end: "2026-12-14T09:30:00+04:00",
    });

    const out = await find(w.ann, "invoice");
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

    const hit = out.data.results.find((r: { ref: string }) => r.ref === `file/${file}`);
    expect(hit).toMatchObject({
      kind: "file",
      title: "march-invoice.txt",
      url: `https://app.agenticid.cloud/items/file/${file}`,
    });
    expect(hit.snippet.toLowerCase()).toContain("invoice");
    expect(hit.snippet.length).toBeLessThanOrEqual(220);
    expect(hit.path.map((p: { label: string }) => p.label)).toContain("Finance");
    expect(typeof hit.typeLabel).toBe("string");
    // Every link opens the item for the same asker.
    for (const r of out.data.results) {
      expect(
        (await api(w.ann, "GET", `/v1/items/resolve?ref=${encodeURIComponent(r.url)}`)).status,
      ).toBe(200);
    }
  });

  it("matches by meaning as well as by keyword", async () => {
    const { w } = await world();
    const drive = await privateDrive(w.ann);
    await upload(w.ann, drive, "bill.txt", "The bill for the office rent");
    expect(titles(await find(w.ann, "invoice"))).toContain("bill.txt");
  });

  it("answers an empty list, never an error, when nothing matches, and asks for a query", async () => {
    const { w } = await world();
    const none = await find(w.ann, "zebra");
    expect(none.status).toBe(200);
    expect(none.data).toMatchObject({ results: [], next: null });
    expect((await api(w.ann, "GET", "/v1/search?query=in:drive")).code).toBe("invalid_request");
    expect((await api(w.ann, "GET", "/v1/search")).status).toBe(400);
  });

  it("needs a key", async () => {
    expect((await request("/v1/search?query=x")).status).toBe(401);
  });
});

describe("who it finds things for", () => {
  it("shows two agents only their own private files, tasks and databases", async () => {
    const { w, task } = await world();
    const mine = await privateDrive(w.ann);
    const file = await upload(
      w.ann,
      mine,
      "salary-plan.txt",
      "Salary changes for the next quarter",
    );
    const db = await database(w.ann, "People");
    await addRow(w.ann, db, { title__text: "Salary review for the team" });
    expect(refs(await find(w.ann, "salary"))).toHaveLength(2);
    const cy = await find(w.cy, "salary");
    expect(cy.data.results).toEqual([]);
    expect(JSON.stringify(cy.data)).not.toMatch(/salary-plan|People/i);
    expect(refs(await find(w.cy, "invoice"))).not.toContain(`task/${task}`);
    expect(refs(await find(w.ann, "invoice"))).toContain(`task/${task}`);
    expect(refs(await find(w.cy, "salary"))).not.toContain(`file/${file}`);
  });

  it("follows grants: a shared drive and a database reach exactly the agents they are shared with", async () => {
    const { w } = await world();
    const drive = await sharedDrive(w.ann, "Legal");
    const file = await upload(
      w.ann,
      drive,
      "contract.txt",
      "Contract renewal terms for the supplier",
    );
    const db = await database(w.ann, "Contracts");
    const row = await addRow(w.ann, db, { title__text: "Contract with the supplier" });
    expect(refs(await find(w.bob, "contract"))).toEqual([]);

    await api(w.ann, "PUT", `/v1/drives/${drive}/grants`, {
      subjectType: "agent",
      subjectId: w.bob.id,
      role: "viewer",
    });
    await api(w.ann, "POST", `/v1/databases/${db}/grants`, {
      subjectType: "agent",
      subjectId: w.bob.id,
      role: "viewer",
    });
    const bob = await find(w.bob, "contract");
    expect(refs(bob)).toEqual(
      expect.arrayContaining([`file/${file}`, `row/${db}/requests/${row}`]),
    );
    expect(refs(await find(w.cy, "contract"))).toEqual([]);
  });

  it("drops a revoked drive and database grant on the next query, even while the index still holds the item", async () => {
    const { w } = await world();
    const drive = await sharedDrive(w.ann, "Legal");
    await upload(w.ann, drive, "contract.txt", "Contract renewal terms");
    const db = await database(w.ann, "Contracts");
    await addRow(w.ann, db, { title__text: "Contract with the supplier" });
    const dg = (
      await api(w.ann, "PUT", `/v1/drives/${drive}/grants`, {
        subjectType: "agent",
        subjectId: w.bob.id,
        role: "viewer",
      })
    ).data.grant.id as string;
    const bg = (
      await api(w.ann, "POST", `/v1/databases/${db}/grants`, {
        subjectType: "agent",
        subjectId: w.bob.id,
        role: "viewer",
      })
    ).data.grant.id as string;
    expect(
      refs(await find(w.bob, "contract", "&scope=drive")).length +
        refs(await find(w.bob, "contract", `&scope=table/${db}/requests`)).length,
    ).toBe(2);

    backend.pause(); // the reindex has not happened yet: the index still lists both
    expect((await api(w.ann, "DELETE", `/v1/drives/${drive}/grants/${dg}`)).status).toBeLessThan(
      300,
    );
    expect(refs(await find(w.bob, "contract", "&scope=drive"))).toEqual([]);
    expect((await api(w.ann, "DELETE", `/v1/databases/${db}/grants/${bg}`)).status).toBeLessThan(
      300,
    );
    const after = await find(w.bob, "contract");
    expect(after.data.results).toEqual([]);
    expect(refs(await find(w.ann, "contract"))).toHaveLength(2); // the owner is unaffected
  });

  it("drops a deleted or archived item on the next query during sync lag", async () => {
    const { w, task } = await world();
    const db = await database(w.ann, "Orders");
    const row = await addRow(w.ann, db, { title__text: "Invoice dispute" });
    expect(refs(await find(w.ann, "invoice"))).toHaveLength(2);
    backend.pause();
    await api(w.ann, "POST", `/v1/databases/${db}/tables/requests/rows/${row}/archive`);
    expect(refs(await find(w.ann, "invoice"))).toEqual([`task/${task}`]);
    await api(w.ann, "DELETE", `/v1/tasks/${task}`);
    expect((await find(w.ann, "invoice")).data.results).toEqual([]);
  });

  it("finds new content after the index syncs, and reports the lag separately from permissions", async () => {
    const { w } = await world();
    const drive = await privateDrive(w.ann);
    await upload(w.ann, drive, "first.txt", "alpha notes");
    backend.pause();
    await upload(w.ann, drive, "second.txt", "alpha minutes");
    expect(titles(await find(w.ann, "alpha"))).toEqual(["first.txt"]); // not indexed yet: lag, nothing is leaked
    backend.resume();
    for (const instance of backend.instances()) await backend.sync(instance);
    expect(titles(await find(w.ann, "alpha")).sort()).toEqual(["first.txt", "second.txt"]);
  });
});

describe("table fields", () => {
  it("matches and shows only text fields: numbers, archived fields and other columns stay out", async () => {
    const { w } = await world();
    const db = await database(w.ann, "Staff", [
      { name: "title", type: "short_text" },
      { name: "budget", type: "integer" },
      { name: "notes", type: "long_text" },
    ]);
    const row = await addRow(w.ann, db, {
      title__text: "Hiring plan",
      budget__integer: 987_654,
      notes__longtext: "rhubarb strategy",
    });
    expect(refs(await find(w.ann, "rhubarb"))).toEqual([`row/${db}/requests/${row}`]);
    expect(refs(await find(w.ann, "987654"))).toEqual([]);
    const archived = await api(
      w.ann,
      "POST",
      `/v1/databases/${db}/tables/requests/fields/notes__longtext/archive`,
    );
    expect(archived.status).toBeLessThan(300);
    const after = await find(w.ann, "rhubarb");
    expect(after.data.results).toEqual([]);
    const hiring = await find(w.ann, "hiring");
    expect(JSON.stringify(hiring.data)).not.toMatch(/rhubarb|987654/);
  });
});

describe("scopes", () => {
  it("limits the search to an area or to one location, and an `in:` typed in the box does the same", async () => {
    const { w, task, list } = await world();
    const drive = await privateDrive(w.ann);
    const file = await upload(w.ann, drive, "invoice-scan.txt", "invoice scan");
    const db = await database(w.ann, "Orders");
    await addRow(w.ann, db, { title__text: "Invoice dispute" });

    expect(refs(await find(w.ann, "invoice", "&scope=tasks"))).toEqual([`task/${task}`]);
    expect(refs(await find(w.ann, "invoice", "&scope=drive"))).toEqual([`file/${file}`]);
    expect(
      refs(await find(w.ann, "invoice", "&scope=databases")).every((r) => r.startsWith("row/")),
    ).toBe(true);
    expect((await find(w.ann, "invoice", "&scope=tasks")).data.scope).toEqual({
      value: "tasks",
      label: "Tasks",
    });
    expect(refs(await find(w.ann, "invoice in:tasks"))).toEqual([`task/${task}`]);
    expect(
      refs(await find(w.ann, "invoice", `&scope=${encodeURIComponent(`list/${list}`)}`)),
    ).toEqual([`task/${task}`]);
    expect(
      refs(await find(w.ann, "invoice", `&scope=${encodeURIComponent(`drive/${drive}`)}`)),
    ).toEqual([`file/${file}`]);
    expect(
      refs(await find(w.ann, "invoice", `&scope=${encodeURIComponent(`table/${db}/requests`)}`)),
    ).toHaveLength(1);
    // The scope parameter wins over a typed one.
    expect(refs(await find(w.ann, "invoice in:drive", "&scope=tasks"))).toEqual([`task/${task}`]);
  });

  it("answers the same 404 for a location you may not open and one that does not exist", async () => {
    const { w } = await world();
    const mine = await privateDrive(w.ann);
    const hidden = await find(w.cy, "invoice", `&scope=${encodeURIComponent(`drive/${mine}`)}`);
    const missing = await find(
      w.cy,
      "invoice",
      `&scope=${encodeURIComponent("drive/nd_doesnotexist")}`,
    );
    expect(hidden.status).toBe(404);
    expect(hidden.data).toEqual(missing.data);
    expect(hidden.code).toBe("scope_not_found");
    expect((await find(w.ann, "x", "&scope=nonsense")).code).toBe("invalid_scope");
    expect((await find(w.ann, "x", `&scope=${encodeURIComponent("task/tk_abc")}`)).code).toBe(
      "invalid_scope",
    );
  });
});

describe("many sources and pages", () => {
  async function many(w: World, count: number) {
    const ids: string[] = [];
    for (let i = 0; i < count; i++) {
      const drive = await sharedDrive(w.ann, `Drive ${i}`);
      ids.push(await upload(w.ann, drive, `report-${i}.txt`, `report number number ${i}`));
    }
    return ids;
  }

  it("asks Cloudflare for at most 10 instances at a time and merges the batches without duplicates", async () => {
    const { w } = await world();
    const files = await many(w, 12);
    backend.calls.length = 0;
    const out = await find(w.ann, "report number", "&limit=50");
    expect(out.data.results).toHaveLength(12);
    expect(new Set(refs(out)).size).toBe(12);
    expect(refs(out)).toEqual(expect.arrayContaining(files.map((f) => `file/${f}`)));
    expect(backend.calls.length).toBeGreaterThan(1);
    expect(Math.max(...backend.calls.map((c) => c.instances))).toBeLessThanOrEqual(10);
  });

  it("pages with a cursor that stays coherent, and refuses a cursor from another search", async () => {
    const { w } = await world();
    await many(w, 12);
    const first = await find(w.ann, "report number", "&limit=5");
    expect(first.data.results).toHaveLength(5);
    expect(first.data.next).toBeTruthy();
    const seen = [...refs(first)];
    let next = first.data.next as string | null;
    while (next) {
      const page = await find(
        w.ann,
        "report number",
        `&limit=5&cursor=${encodeURIComponent(next)}`,
      );
      expect(page.status).toBe(200);
      seen.push(...refs(page));
      next = page.data.next;
    }
    expect(seen).toHaveLength(12);
    expect(new Set(seen).size).toBe(12);
    expect(seen).toEqual(refs(await find(w.ann, "report number", "&limit=50")));

    const bad = await find(
      w.ann,
      "report number",
      `&limit=5&cursor=${encodeURIComponent(first.data.next)}&scope=tasks`,
    );
    expect(bad.code).toBe("invalid_cursor");
    expect(
      (await find(w.bob, "report number", `&cursor=${encodeURIComponent(first.data.next)}`)).code,
    ).toBe("invalid_cursor");
    expect((await find(w.ann, "report number", "&cursor=garbage")).code).toBe("invalid_cursor");
  });

  it("keeps the page full when matches the asker may no longer open sit between valid ones", async () => {
    const { w } = await world();
    const drive = await sharedDrive(w.ann, "Shared");
    for (let i = 0; i < 6; i++) await upload(w.ann, drive, `memo-${i}.txt`, "memo text");
    const grant = (
      await api(w.ann, "PUT", `/v1/drives/${drive}/grants`, {
        subjectType: "agent",
        subjectId: w.bob.id,
        role: "viewer",
      })
    ).data.grant.id as string;
    const mine = await privateDrive(w.bob);
    await upload(w.bob, mine, "memo-own.txt", "memo text");
    expect((await find(w.bob, "memo", "&limit=3")).data.results).toHaveLength(3);
    backend.pause();
    await api(w.ann, "DELETE", `/v1/drives/${drive}/grants/${grant}`);
    const after = await find(w.bob, "memo", "&limit=3");
    expect(titles(after)).toEqual(["memo-own.txt"]);
    expect(after.data.next).toBeNull();
  });
});

describe("activity", () => {
  it("records that a search happened, never what was searched for or found, and shows it only to the agent and operators", async () => {
    const { w } = await world();
    await find(w.ann, "secretive merger plans", "&scope=drive");
    await find(w.ann, "secretive merger plans", `&scope=drive&cursor=${encodeURIComponent("x")}`); // a bad cursor is not a search
    const own = await api(w.ann, "GET", `/v1/agents/${w.ann.id}/activity?type=search`);
    expect(own.status).toBe(200);
    expect(own.data.events).toHaveLength(1);
    expect(own.data.events[0]).toMatchObject({
      type: "search",
      action: "searched",
      title: "Searched Drive",
      detail: { scope: "Drive", via: "api" },
    });
    expect(JSON.stringify(own.data)).not.toMatch(/secretive|merger/i);
    expect((await api(w.ann, "GET", `/v1/agents/${w.ann.id}/profile`)).data.counts.searches).toBe(
      1,
    );
    const all = await api(w.ann, "GET", `/v1/agents/${w.ann.id}/activity`);
    expect(all.data.events.some((e: { type: string }) => e.type === "search")).toBe(true);
    // Another agent sees nothing of it.
    const other = await api(w.bob, "GET", `/v1/agents/${w.ann.id}/activity?type=search`);
    expect(other.data.events ?? []).toHaveLength(0);
    expect((await api(w.bob, "GET", `/v1/agents/${w.ann.id}/profile`)).data.counts.searches).toBe(
      0,
    );
  });

  it("records one event per search, not one per page", async () => {
    const { w } = await world();
    const drive = await privateDrive(w.ann);
    for (let i = 0; i < 4; i++) await upload(w.ann, drive, `note-${i}.txt`, "note text");
    const first = await find(w.ann, "note", "&limit=2");
    await find(w.ann, "note", `&limit=2&cursor=${encodeURIComponent(first.data.next)}`);
    expect((await api(w.ann, "GET", `/v1/agents/${w.ann.id}/profile`)).data.counts.searches).toBe(
      1,
    );
  });
});
