/**
 * Permanent item links and comments (issue #180): every kind opens by its ref with the right parent, a rename or a move
 * keeps the link working, access is the area's own access (a missing item and a forbidden one answer the same 404) and the
 * discussion is one list per item with its own lifecycle.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useStore as useDatabases } from "@/server/databases/store";
import { memoryStore, useStore as useDrive } from "@/server/drive/store";

import { request } from "../support/app";
import { memoryD1 } from "../support/memory-d1";
import { api, seedWorld } from "../support/teams-world";
import type { Person } from "../support/teams-world";

vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());
vi.mock("void/storage", async () => (await import("../support/storage")).voidStorageMock());
vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());
vi.mock("@/server/clerk-orgs", () => ({ memberClerkIds: async () => [] }));

beforeEach(() => {
  useDatabases(memoryD1());
  useDrive(memoryStore());
});

const resolve = (who: Person, ref: string) =>
  api(who, "GET", `/v1/items/resolve?ref=${encodeURIComponent(ref)}`);
const comments = (who: Person, ref: string, query = "") =>
  api(who, "GET", `/v1/items/comments?ref=${encodeURIComponent(ref)}${query}`);
const say = (who: Person, ref: string, body: string, parentId?: string) =>
  api(who, "POST", "/v1/items/comments", { ref, body, parentId });
const upload = (who: Person, driveId: string, name: string, parent?: string) =>
  Promise.resolve(
    request(
      `/v1/drives/${driveId}/files?name=${encodeURIComponent(name)}${parent ? `&parent=${parent}` : ""}`,
      {
        bearer: who.key,
        method: "POST",
        body: "hello",
        headers: { "content-type": "application/octet-stream" },
      },
    ),
  ).then(async (r: Response) => ({ status: r.status, data: (await r.json()) as any }));

describe("opening an item by its ref", () => {
  it("opens tasks, task lists and events with the parent they belong to", async () => {
    const w = await seedWorld();
    const list = (await api(w.ann, "POST", "/v1/tasks/lists", { name: "Launch" })).data.list
      .id as string;
    const task = (await api(w.ann, "POST", "/v1/tasks", { list, title: "Write notes" })).data.task
      .id as string;
    const event = (
      await api(w.ann, "POST", "/v1/calendar/events", {
        title: "Standup",
        start: "2026-12-14T09:00:00+04:00",
        end: "2026-12-14T09:30:00+04:00",
      })
    ).data.event.id as string;

    const t = await resolve(w.ann, `task/${task}`);
    expect(t.status).toBe(200);
    expect(t.data.item).toMatchObject({
      kind: "task",
      title: "Write notes",
      url: `https://app.agenticid.cloud/items/task/${task}`,
      parent: { ref: `list/${list}` },
      access: { read: true, comment: true },
    });
    expect(t.data.item.breadcrumbs.at(-1).label).toBe("Write notes");

    const l = await resolve(w.ann, `list/${list}`);
    expect(l.data.item).toMatchObject({ kind: "list", title: "Launch", area: "tasks" });

    const e = await resolve(w.ann, `event/${event}`);
    expect(e.data.item).toMatchObject({ kind: "event", title: "Standup", area: "calendar" });
    expect(e.data.item.parent.ref).toMatch(/^calendar\//);
  });

  it("opens an agent, a team and an inbox", async () => {
    const w = await seedWorld();
    const team = (await api(w.ann, "POST", "/v1/teams", { name: "Crew" })).data.team.id as string;
    expect((await resolve(w.bob, `agent/${w.ann.slug}`)).data.item).toMatchObject({
      kind: "agent",
      ref: `agent/${w.ann.id}`,
      title: "Ann",
    });
    expect((await resolve(w.bob, `agent/${w.ann.id}`)).status).toBe(200);
    expect((await resolve(w.ann, `team/${team}`)).data.item).toMatchObject({
      kind: "team",
      title: "Crew",
    });
  });

  it("opens a database, a table and a row, and the link survives renames", async () => {
    const w = await seedWorld();
    const id = (await api(w.ann, "POST", "/v1/databases", { name: "Orders" })).data.database
      .id as string;
    await api(w.ann, "POST", `/v1/databases/${id}/tables`, {
      key: "requests",
      fields: [{ name: "title", type: "short_text" }],
    });
    const made = await api(w.ann, "POST", `/v1/databases/${id}/tables/requests/rows`, {
      data: { title__text: "Confirm revised delivery window" },
    });
    const row = made.data.row.id as string;

    const r = await resolve(w.ann, `row/${id}/requests/${row}`);
    expect(r.status).toBe(200);
    expect(r.data.item).toMatchObject({
      kind: "row",
      area: "databases",
      parent: { ref: `table/${id}/requests` },
    });
    expect(r.data.item.title).toContain("Confirm revised delivery window");
    expect(r.data.item.breadcrumbs.map((c: { label: string }) => c.label).slice(0, 2)).toEqual([
      "Databases",
      "Orders",
    ]);

    await api(w.ann, "PATCH", `/v1/databases/${id}`, { name: "Orders 2026" });
    const seen = (await api(w.ann, "GET", `/v1/databases/${id}/tables/requests`)).data.table
      .updatedAt as number;
    expect(
      (
        await api(w.ann, "PATCH", `/v1/databases/${id}/tables/requests`, {
          label: "Customer requests",
          updatedAt: seen,
        })
      ).status,
    ).toBe(200);
    const again = await resolve(w.ann, `row/${id}/requests/${row}`);
    expect(again.status).toBe(200);
    expect(again.data.item.breadcrumbs.map((c: { label: string }) => c.label)).toEqual(
      expect.arrayContaining(["Orders 2026", "Customer requests"]),
    );

    expect((await resolve(w.ann, `table/${id}/requests`)).data.item.parent.ref).toBe(
      `database/${id}`,
    );
    expect((await resolve(w.ann, `database/${id}`)).data.item.kind).toBe("database");
  });

  it("opens a drive, a folder and a file with the folder as the parent", async () => {
    const w = await seedWorld();
    const drive = (await api(w.ann, "POST", "/v1/drives", { name: "Research" })).data.drive
      .id as string;
    const a = (await api(w.ann, "POST", `/v1/drives/${drive}/folders`, { name: "A" })).data.node
      .id as string;
    const file = (await upload(w.ann, drive, "plan.txt", a)).data.node.id as string;
    expect((await resolve(w.ann, `file/${file}`)).data.item).toMatchObject({
      kind: "file",
      title: "plan.txt",
      parent: { ref: `folder/${a}` },
      area: "drive",
    });
    expect((await resolve(w.ann, `folder/${a}`)).data.item.parent.ref).toBe(`drive/${drive}`);
    expect((await resolve(w.ann, `drive/${drive}`)).data.item).toMatchObject({
      kind: "drive",
      title: "Research",
    });
    expect((await resolve(w.cy, `file/${file}`)).status).toBe(404);
  });

  it("answers one 404 for a missing item, an item of another agent and a bad-looking ref, and 400 for a malformed ref", async () => {
    const w = await seedWorld();
    const list = (await api(w.ann, "POST", "/v1/tasks/lists", { name: "Private" })).data.list
      .id as string;
    const task = (await api(w.ann, "POST", "/v1/tasks", { list, title: "Secret plan" })).data.task
      .id as string;
    const hidden = await resolve(w.cy, `task/${task}`);
    const missing = await resolve(w.cy, "task/tk_doesnotexist");
    expect(hidden.status).toBe(404);
    expect(hidden.data).toEqual(missing.data);
    expect(JSON.stringify(hidden.data)).not.toContain("Secret");
    expect((await resolve(w.ann, "nonsense")).status).toBe(400);
    expect((await resolve(w.ann, "task/../x")).code).toBe("invalid_ref");
    expect((await resolve(w.ann, "bogus/abc")).code).toBe("invalid_ref");
  });

  it("accepts the full link as the ref", async () => {
    const w = await seedWorld();
    const list = (await api(w.ann, "POST", "/v1/tasks/lists", { name: "Launch" })).data.list
      .id as string;
    const out = await resolve(w.ann, `https://app.agenticid.cloud/items/list/${list}?x=1`);
    expect(out.status).toBe(200);
    expect(out.data.item.ref).toBe(`list/${list}`);
  });

  it("needs a key", async () => {
    expect((await request("/v1/items/resolve?ref=agent/x")).status).toBe(401);
  });
});

describe("comments", () => {
  async function aTask(w: Awaited<ReturnType<typeof seedWorld>>) {
    const list = (await api(w.ann, "POST", "/v1/tasks/lists", { name: "Launch" })).data.list
      .id as string;
    return `task/${(await api(w.ann, "POST", "/v1/tasks", { list, title: "Write notes" })).data.task.id as string}`;
  }

  it("adds, lists, replies, edits and removes", async () => {
    const w = await seedWorld();
    const ref = await aTask(w);
    expect((await comments(w.ann, ref)).data).toMatchObject({ comments: [], total: 0, next: null });

    const first = await say(w.ann, ref, "First thought");
    expect(first.status).toBe(201);
    expect(first.data.comment).toMatchObject({
      body: "First thought",
      author: { type: "agent", id: w.ann.id },
      parentId: null,
      editedAt: null,
      removed: false,
      can: { edit: true, remove: true },
    });

    const reply = await say(w.ann, ref, "And a reply", first.data.comment.id);
    expect(reply.data.comment.parentId).toBe(first.data.comment.id);
    const replyToReply = await say(w.ann, ref, "Deeper", reply.data.comment.id);
    expect(replyToReply.data.comment.parentId).toBe(first.data.comment.id);

    const listed = await comments(w.ann, ref);
    expect(listed.data.total).toBe(3);
    expect(listed.data.comments.map((c: { body: string }) => c.body)).toEqual([
      "First thought",
      "And a reply",
      "Deeper",
    ]);

    const edited = await api(w.ann, "PATCH", `/v1/items/comments/${first.data.comment.id}`, {
      body: "First thought, edited",
    });
    expect(edited.data.comment).toMatchObject({ body: "First thought, edited" });
    expect(edited.data.comment.editedAt).toBeTruthy();

    const removed = await api(w.ann, "DELETE", `/v1/items/comments/${first.data.comment.id}`);
    expect(removed.data).toEqual({ id: first.data.comment.id, removed: true });
    const after = await comments(w.ann, ref);
    const gone = after.data.comments.find((c: { id: string }) => c.id === first.data.comment.id);
    expect(gone).toMatchObject({ removed: true, body: "" });
    expect(after.data.comments).toHaveLength(3);

    await api(w.ann, "DELETE", `/v1/items/comments/${reply.data.comment.id}`);
    await api(w.ann, "DELETE", `/v1/items/comments/${replyToReply.data.comment.id}`);
    expect((await comments(w.ann, ref)).data.comments).toHaveLength(0);
  });

  it("pages the discussion", async () => {
    const w = await seedWorld();
    const ref = await aTask(w);
    for (let i = 1; i <= 5; i++) await say(w.ann, ref, `Note ${i}`);
    const first = await comments(w.ann, ref, "&limit=2");
    expect(first.data.comments).toHaveLength(2);
    expect(first.data.next).toBeTruthy();
    const second = await comments(
      w.ann,
      ref,
      `&limit=2&cursor=${encodeURIComponent(first.data.next)}`,
    );
    expect(second.data.comments).toHaveLength(2);
    const third = await comments(
      w.ann,
      ref,
      `&limit=2&cursor=${encodeURIComponent(second.data.next)}`,
    );
    expect(third.data.comments).toHaveLength(1);
    expect(third.data.next).toBeNull();
    const bodies = [...first.data.comments, ...second.data.comments, ...third.data.comments].map(
      (c: { body: string }) => c.body,
    );
    expect(new Set(bodies).size).toBe(5);
    expect((await comments(w.ann, ref, "&cursor=garbage")).status).toBe(400);
  });

  it("checks the body, the parent and who may change a comment", async () => {
    const w = await seedWorld();
    const ref = await aTask(w);
    expect((await say(w.ann, ref, "   ")).status).toBe(422);
    expect((await say(w.ann, ref, "x".repeat(2001))).status).toBe(400);
    expect((await say(w.ann, ref, "ok", "ic_missing")).status).toBe(422);
    const c = (await say(w.ann, ref, "Mine")).data.comment.id as string;
    expect(
      (await api(w.bob, "PATCH", `/v1/items/comments/${c}`, { body: "Hijack" })).status,
    ).toBeGreaterThanOrEqual(403);
    expect((await api(w.bob, "DELETE", `/v1/items/comments/${c}`)).status).toBeGreaterThanOrEqual(
      403,
    );
    expect((await comments(w.ann, ref)).data.comments[0].body).toBe("Mine");
  });

  it("gives a stranger no discussion and no hint that it exists", async () => {
    const w = await seedWorld();
    const ref = await aTask(w);
    await say(w.ann, ref, "Private words");
    const read = await comments(w.cy, ref);
    expect(read.status).toBe(404);
    expect(JSON.stringify(read.data)).not.toContain("Private");
    expect((await say(w.cy, ref, "Let me in")).status).toBe(404);
  });

  it("stops a person who lost access, and keeps the earlier comments for the others", async () => {
    const w = await seedWorld();
    const crew = (await api(w.ann, "POST", "/v1/teams", { name: "Crew" })).data.team.id as string;
    const invite = (
      await api(w.ann, "POST", `/v1/teams/${crew}/invitations`, { agentId: w.bob.id })
    ).data.invitation.id as string;
    await api(w.bob, "POST", `/v1/invitations/${invite}/accept`);
    const list = (await api(w.ann, "POST", "/v1/tasks/lists", { name: "Crew list", team: crew }))
      .data.list.id as string;
    const task = (await api(w.ann, "POST", "/v1/tasks", { list, title: "Shared work" })).data.task
      .id as string;
    const ref = `task/${task}`;
    expect((await comments(w.bob, ref)).status).toBe(200);
    await say(w.bob, ref, "Bob was here");
    await api(w.ann, "DELETE", `/v1/teams/${crew}/members/${w.bob.id}`);
    expect((await comments(w.bob, ref)).status).toBe(404);
    expect((await say(w.bob, ref, "Still here?")).status).toBe(404);
    expect(
      (await comments(w.ann, ref)).data.comments.map((c: { body: string }) => c.body),
    ).toContain("Bob was here");
  });

  it("keeps the discussion of a drive file for those who may open it", async () => {
    const w = await seedWorld();
    const drive = (await api(w.ann, "POST", "/v1/drives", { name: "Research" })).data.drive
      .id as string;
    const file = (await upload(w.ann, drive, "plan.txt")).data.node.id as string;
    expect((await say(w.ann, `file/${file}`, "Looks good")).status).toBe(201);
    expect(
      (await comments(w.ann, `file/${file}`)).data.comments.map((c: { body: string }) => c.body),
    ).toEqual(["Looks good"]);
    expect((await comments(w.cy, `file/${file}`)).status).toBe(404);
  });

  it("lets a read-only commenter see the discussion but not write to a database row it can only view", async () => {
    const w = await seedWorld();
    const id = (await api(w.ann, "POST", "/v1/databases", { name: "Orders" })).data.database
      .id as string;
    await api(w.ann, "POST", `/v1/databases/${id}/tables`, {
      key: "requests",
      fields: [{ name: "title", type: "short_text" }],
    });
    const row = (
      await api(w.ann, "POST", `/v1/databases/${id}/tables/requests/rows`, {
        data: { title__text: "A" },
      })
    ).data.row.id as string;
    const ref = `row/${id}/requests/${row}`;
    await api(w.ann, "POST", `/v1/databases/${id}/grants`, {
      subjectType: "agent",
      subjectId: w.bob.id,
      role: "viewer",
    });
    const view = await comments(w.bob, ref);
    expect(view.status).toBe(200);
    expect(view.data.access.comment).toBe(false);
    expect((await say(w.bob, ref, "Can I?")).status).toBe(403);
    await api(w.ann, "POST", `/v1/databases/${id}/grants`, {
      subjectType: "agent",
      subjectId: w.bob.id,
      role: "commenter",
    });
    expect((await say(w.bob, ref, "Now I can")).status).toBe(201);
  });

  it("shows the comments of a row's own timeline in the same list", async () => {
    const w = await seedWorld();
    const id = (await api(w.ann, "POST", "/v1/databases", { name: "Orders" })).data.database
      .id as string;
    await api(w.ann, "POST", `/v1/databases/${id}/tables`, {
      key: "requests",
      fields: [{ name: "title", type: "short_text" }],
    });
    const row = (
      await api(w.ann, "POST", `/v1/databases/${id}/tables/requests/rows`, {
        data: { title__text: "A" },
      })
    ).data.row.id as string;
    await api(w.ann, "POST", `/v1/databases/${id}/tables/requests/rows/${row}/comments`, {
      body: "From the timeline",
    });
    await say(w.ann, `row/${id}/requests/${row}`, "From the item page");
    const bodies = (await comments(w.ann, `row/${id}/requests/${row}`)).data.comments.map(
      (c: { body: string }) => c.body,
    );
    expect(bodies).toEqual(expect.arrayContaining(["From the timeline", "From the item page"]));
  });
});

describe("url and parent on what the API already reads", () => {
  const APP = "https://app.agenticid.cloud/items";

  it("adds the permanent link and the parent to tasks, lists and events", async () => {
    const w = await seedWorld();
    const list = (await api(w.ann, "POST", "/v1/tasks/lists", { name: "Launch" })).data.list
      .id as string;
    const task = (await api(w.ann, "POST", "/v1/tasks", { list, title: "Write notes" })).data.task
      .id as string;
    const event = (
      await api(w.ann, "POST", "/v1/calendar/events", {
        title: "Standup",
        start: "2026-12-14T09:00:00+04:00",
        end: "2026-12-14T09:30:00+04:00",
      })
    ).data.event.id as string;

    expect((await api(w.ann, "GET", `/v1/tasks/${task}`)).data.task).toMatchObject({
      url: `${APP}/task/${task}`,
      parent: { ref: `list/${list}`, url: `${APP}/list/${list}` },
    });
    expect((await api(w.ann, "GET", "/v1/tasks")).data.tasks[0]).toMatchObject({
      url: `${APP}/task/${task}`,
      parent: { ref: `list/${list}` },
    });
    expect((await api(w.ann, "GET", `/v1/tasks/lists/${list}`)).data.list).toMatchObject({
      url: `${APP}/list/${list}`,
      parent: { ref: null, url: "https://app.agenticid.cloud/tasks" },
    });
    expect((await api(w.ann, "GET", `/v1/calendar/events/${event}`)).data.event).toMatchObject({
      url: `${APP}/event/${event}`,
      parent: { ref: `calendar/${w.ann.id}` },
    });
  });

  it("adds them to agents, teams and databases, tables and rows", async () => {
    const w = await seedWorld();
    expect((await api(w.ann, "GET", `/v1/agents/${w.bob.id}`)).data.agent).toMatchObject({
      url: `${APP}/agent/${w.bob.id}`,
      parent: { ref: null },
    });
    expect((await api(w.ann, "GET", "/v1/me")).data.agent.url).toBe(`${APP}/agent/${w.ann.id}`);
    const team = (await api(w.ann, "POST", "/v1/teams", { name: "Crew" })).data.team.id as string;
    expect((await api(w.ann, "GET", `/v1/teams/${team}`)).data.team.url).toBe(
      `${APP}/team/${team}`,
    );

    const id = (await api(w.ann, "POST", "/v1/databases", { name: "Orders" })).data.database
      .id as string;
    await api(w.ann, "POST", `/v1/databases/${id}/tables`, {
      key: "requests",
      fields: [{ name: "title", type: "short_text" }],
    });
    const row = (
      await api(w.ann, "POST", `/v1/databases/${id}/tables/requests/rows`, {
        data: { title__text: "A" },
      })
    ).data.row.id as string;
    expect((await api(w.ann, "GET", `/v1/databases/${id}`)).data.database.url).toBe(
      `${APP}/database/${id}`,
    );
    expect((await api(w.ann, "GET", `/v1/databases/${id}/tables`)).data.tables[0]).toMatchObject({
      url: `${APP}/table/${id}/requests`,
      parent: { ref: `database/${id}` },
    });
    expect(
      (await api(w.ann, "GET", `/v1/databases/${id}/tables/requests/rows/${row}`)).data.row,
    ).toMatchObject({
      url: `${APP}/row/${id}/requests/${row}`,
      parent: { ref: `table/${id}/requests` },
    });
    expect(
      (await api(w.ann, "GET", `/v1/databases/${id}/tables/requests/rows`)).data.rows[0].parent.ref,
    ).toBe(`table/${id}/requests`);
  });

  it("adds them to drive files and folders, with the folder or the drive as parent", async () => {
    const w = await seedWorld();
    const drive = (await api(w.ann, "POST", "/v1/drives", { name: "Research" })).data.drive
      .id as string;
    const folder = (await api(w.ann, "POST", `/v1/drives/${drive}/folders`, { name: "Plans" })).data
      .node.id as string;
    const file = (await upload(w.ann, drive, "plan.txt", folder)).data.node.id as string;
    expect((await api(w.ann, "GET", `/v1/drives/${drive}/files/${file}`)).data.node).toMatchObject({
      url: `${APP}/file/${file}`,
      parent: { ref: `folder/${folder}` },
    });
    const root = (await api(w.ann, "GET", `/v1/drives/${drive}/nodes`)).data.items.find(
      (n: { id: string }) => n.id === folder,
    );
    expect(root).toMatchObject({
      url: `${APP}/folder/${folder}`,
      parent: { ref: `drive/${drive}` },
    });
    expect((await api(w.ann, "GET", `/v1/drives/${drive}`)).data.drive.url).toBe(
      `${APP}/drive/${drive}`,
    );
  });

  it("leaves the answers of writes and of the item routes alone", async () => {
    const w = await seedWorld();
    const created = (await api(w.ann, "POST", "/v1/tasks/lists", { name: "Launch" })).data.list;
    expect(created.url).toBeUndefined();
  });
});
