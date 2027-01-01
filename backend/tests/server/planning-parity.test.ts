/**
 * Calendar and Tasks parity (issues #101 and #102): every operation runs through the HTTP API and through the real
 * CLI with identical inputs, in its own fresh workspace, and the two traces must be identical once ids, times of
 * writing and the workspace name are normalized. Denied cases are part of the trace, so they must match too.
 * Guests are agents of the workspace or an outside address, which is mailed an invitation: the mail is captured by the
 * test harness (nothing leaves the test) and both surfaces must send the same mails.
 */
import { agentTeamMembers } from "@schema";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "void/db";
import { createEmailTestHarness } from "void/email/testing";

import { apiDocument } from "@/server/api/app";

import { planningSurfaces } from "../support/planning-surfaces";
import type { PlanningSurface } from "../support/planning-surfaces";
import { api, cli, seedWorld } from "../support/teams-world";
import type { Outcome, World } from "../support/teams-world";

vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());
vi.mock("void/storage", async () => (await import("../support/storage")).voidStorageMock());
vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());

let outbox: ReturnType<typeof createEmailTestHarness>;
beforeEach(() => {
  outbox = createEmailTestHarness();
});
afterEach(() => outbox.dispose());

const mailed = () =>
  outbox.messages.map((m) => `${m.to.map((t) => t.email).join(",")} | ${m.subject}`);

type Step = { step: string; ok: boolean; code: string | null; data: unknown };

/** Makes a trace comparable across workspaces: ids become the order they first appear, the workspace name and write times vanish. */
function normalizer(w: World) {
  const seen = new Map<string, string>();
  const idLike = /^(ev|ce|tk|tl|ag|team|ws|tm|key|mb|inv)_[A-Za-z0-9_-]{12,}$/;
  const walk = (v: unknown, key = ""): unknown => {
    if (Array.isArray(v)) return v.map((x) => walk(x, key));
    if (v && typeof v === "object") {
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, k)]));
    }
    if (typeof v !== "string") return v;
    const s = v.split(w.suffix).join("W");
    if (key.endsWith("At") && /^\d{4}-\d\d-\d\dT/.test(s)) return "<time>";
    const id = (x: string) => {
      if (!seen.has(x)) seen.set(x, `<id${seen.size + 1}>`);
      return seen.get(x)!;
    };
    // A permanent link or a reference (`…/items/task/tk_…`, `list/tl_…`): the ids inside become the same placeholders.
    if (s.includes("/") && /^(https?:\/\/|[a-z]+\/)/.test(s)) {
      return s
        .split("/")
        .map((part) => (idLike.test(part) ? id(part) : part))
        .join("/");
    }
    if (idLike.test(s) || /^[0-9a-f]{8}-[0-9a-f]{4}-/.test(s)) {
      if (!seen.has(s)) seen.set(s, `<id${seen.size + 1}>`);
      return seen.get(s);
    }
    return s;
  };
  return (o: Outcome): Pick<Step, "ok" | "code" | "data"> => ({
    ok: o.ok,
    code: o.code,
    data: walk(o.data),
  });
}

const at = (day: number, hour: number, minute = 0) =>
  `2026-12-${String(day).padStart(2, "0")}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00+04:00`;

/** One long scenario, written once and driven by whichever surface is passed in. */
async function calendarScenario(s: PlanningSurface): Promise<Step[]> {
  const w = await seedWorld();
  const norm = normalizer(w);
  const trace: Step[] = [];
  const run = async (step: string, o: Promise<Outcome>) => {
    const out = await o;
    trace.push({ step, ...norm(out) });
    return out;
  };
  const bobAddress = `bob.${w.suffix}-co@mail.agenticid.cloud`;

  const made = await run(
    "create event with guests",
    s.createEvent(w.ann, {
      title: "Standup",
      start: at(14, 9),
      end: at(14, 9, 30),
      location: "https://meet.example/x",
      notes: "Weekly",
      guests: [bobAddress, "outside@example.com"],
    }),
  );
  const id = made.data.event.id as string;
  await run(
    "create all-day event",
    s.createEvent(w.ann, {
      title: "Offsite",
      allDay: true,
      start: "2026-12-20",
      end: "2026-12-22",
    }),
  );
  const weekly = await run(
    "create repeating event",
    s.createEvent(w.ann, {
      title: "Weekly sync",
      start: at(15, 11),
      end: at(15, 12),
      repeat: "weekly",
    }),
  );
  await run(
    "create in UTC",
    s.createEvent(w.ann, {
      title: "Late",
      start: "2026-12-14T21:00:00Z",
      end: "2026-12-14T22:00:00Z",
    }),
  );
  await run("list in a range", s.events(w.ann, { from: "2026-12-14", to: "2026-12-23" }));
  const page1 = await run(
    "list page 1",
    s.events(w.ann, { from: "2026-12-14", to: "2026-12-23", limit: 2 }),
  );
  expect(page1.data.next).toEqual(expect.any(String));
  await run(
    "list page 2",
    s.events(w.ann, { from: "2026-12-14", to: "2026-12-23", limit: 2, cursor: page1.data.next }),
  );
  await run("get event", s.event(w.ann, id));
  await run(
    "update event",
    s.updateEvent(w.ann, id, { title: "Standup (moved)", start: at(15, 9), location: "Room 2" }),
  );
  await run(
    "update clears guests",
    s.updateEvent(
      w.ann,
      (
        await s.createEvent(w.ann, {
          title: "Temp",
          start: at(16, 9),
          end: at(16, 10),
          guests: [bobAddress],
        })
      ).data.event.id,
      { clearGuests: true },
    ),
  );
  await run(
    "invitations for the guest",
    s.invitations(w.bob, { from: "2026-12-14", to: "2026-12-20" }),
  );
  await run(
    "invitations filtered by answer",
    s.invitations(w.bob, { response: "accepted", from: "2026-12-14", to: "2026-12-20" }),
  );
  await run("guest opens the event", s.event(w.bob, id));
  await run("guest answers tentative", s.respond(w.bob, id, "tentative"));
  await run("guest answers accepted", s.respond(w.bob, id, "accepted"));
  await run(
    "invitations filtered by accepted",
    s.invitations(w.bob, { response: "accepted", from: "2026-12-14", to: "2026-12-20" }),
  );
  // Denied cases
  await run("denied: organizer answers", s.respond(w.ann, id, "accepted"));
  await run("denied: guest edits", s.updateEvent(w.bob, id, { title: "Mine now" }));
  await run("denied: guest deletes", s.deleteEvent(w.bob, id));
  await run("denied: stranger opens the event", s.event(w.cy, id));
  await run("denied: stranger answers", s.respond(w.cy, id, "accepted"));
  await run("denied: other agent's calendar", s.events(w.bob, { agent: "ann" }));
  await run(
    "denied: other agent creates on a calendar",
    s.createEvent(w.cy, { title: "Nope", start: at(14, 9), end: at(14, 10), agent: "ann" }),
  );
  await run("denied: unknown agent as a member", s.events(w.cy, { agent: "nobody" }));
  await run(
    "invalid: end before start",
    s.createEvent(w.ann, { title: "Bad", start: at(14, 9), end: at(14, 8) }),
  );
  await run(
    "invalid: end equals start",
    s.createEvent(w.ann, { title: "Bad", start: at(14, 9), end: at(14, 9) }),
  );
  await run(
    "invalid: impossible date",
    s.createEvent(w.ann, {
      title: "Bad",
      start: "2026-02-31T09:00:00+04:00",
      end: "2026-02-31T10:00:00+04:00",
    }),
  );
  await run(
    "invalid: blank title",
    s.createEvent(w.ann, { title: "  ", start: at(14, 9), end: at(14, 10) }),
  );
  await run(
    "invalid: guest is not an email",
    s.createEvent(w.ann, { title: "Bad", start: at(14, 9), end: at(14, 10), guests: ["nope"] }),
  );
  await run(
    "invalid: organizer invites itself",
    s.createEvent(w.ann, {
      title: "Bad",
      start: at(14, 9),
      end: at(14, 10),
      guests: [`ann.${w.suffix}-co@mail.agenticid.cloud`],
    }),
  );
  await run(
    "invalid: all-day end before start",
    s.createEvent(w.ann, { title: "Bad", allDay: true, start: "2026-12-20", end: "2026-12-19" }),
  );
  await run("invalid: bad answer", s.respond(w.bob, id, "maybe"));
  await run("missing event", s.event(w.ann, "ev_missing"));
  // Admin
  await run(
    "admin creates on a member's calendar",
    s.createEvent(w.boss, {
      title: "Set by boss",
      start: at(17, 9),
      end: at(17, 10),
      agent: "ann",
    }),
  );
  await run(
    "admin lists a member's calendar",
    s.events(w.boss, { agent: "ann", from: "2026-12-17", to: "2026-12-18" }),
  );
  await run("admin: unknown agent", s.events(w.boss, { agent: "nobody" }));
  // Deletes
  await run("delete repeating event", s.deleteEvent(w.ann, weekly.data.event.id));
  await run("delete event", s.deleteEvent(w.ann, id));
  await run("deleted event is gone for organizer", s.event(w.ann, id));
  await run("deleted event is gone for guest", s.event(w.bob, id));
  await run(
    "invitations after delete",
    s.invitations(w.bob, { from: "2026-12-14", to: "2026-12-20" }),
  );
  return trace;
}

async function tasksScenario(s: PlanningSurface): Promise<Step[]> {
  const w = await seedWorld();
  const norm = normalizer(w);
  const trace: Step[] = [];
  const run = async (step: string, o: Promise<Outcome>) => {
    const out = await o;
    trace.push({ step, ...norm(out) });
    return out;
  };
  const crew = (await api(w.ann, "POST", "/v1/teams", { name: "Crew" })).data.team.id as string;
  await db.insert(agentTeamMembers).values({
    workspaceId: w.workspaceId,
    teamId: crew,
    agentId: w.bob.id,
    role: "member",
    createdAt: new Date(),
  });

  const mine = await run("create personal list", s.createList(w.ann, { name: "Errands" }));
  const listId = mine.data.list.id as string;
  await run("duplicate list name", s.createList(w.ann, { name: "errands" }));
  await run("blank list name", s.createList(w.ann, { name: " " }));
  await run("share targets", s.teams(w.ann));
  const shared = await run(
    "create shared list",
    s.createList(w.ann, { name: "Launch", team: crew }),
  );
  const sharedId = shared.data.list.id as string;
  await run(
    "denied: share with a team you are not in",
    s.createList(w.cy, { name: "Crew", team: crew }),
  );
  await run("share with All Agents", s.createList(w.ann, { name: "Everyone", team: w.allAgents }));
  await run("lists", s.lists(w.ann));
  await run("get list", s.list(w.ann, listId));
  await run("rename list", s.renameList(w.ann, listId, "Chores"));
  await run("denied: other agent opens a personal list", s.list(w.bob, listId));
  await run("denied: other agent's lists", s.lists(w.bob, "ann"));
  await run("denied: other agent renames a shared list", s.renameList(w.bob, sharedId, "Renamed"));
  await run("shared list is visible to a member", s.lists(w.bob));

  const made = await run(
    "create task",
    s.createTask(w.ann, {
      list: listId,
      title: "Buy milk",
      notes: "Oat",
      assignee: "ann",
      due: "2026-12-14",
      priority: "high",
    }),
  );
  const taskId = made.data.task.id as string;
  await run(
    "create task with status",
    s.createTask(w.ann, { list: listId, title: "Call", status: "in_progress", due: "2026-12-18" }),
  );
  const bobTask = await run(
    "create shared task for a member",
    s.createTask(w.ann, { list: sharedId, title: "Ship", assignee: "bob", due: "2026-12-20" }),
  );
  const bobId = bobTask.data.task.id as string;
  await run(
    "denied: assignee outside the list",
    s.createTask(w.ann, { list: sharedId, title: "Ship 2", assignee: "cy" }),
  );
  await run(
    "denied: assignee on a personal list",
    s.createTask(w.ann, { list: listId, title: "x", assignee: "bob" }),
  );
  await run(
    "denied: other agent adds to a personal list",
    s.createTask(w.bob, { list: listId, title: "Sneak" }),
  );
  await run("invalid: blank title", s.createTask(w.ann, { list: listId, title: " " }));
  await run(
    "invalid: impossible due date",
    s.createTask(w.ann, { list: listId, title: "x", due: "2026-02-30" }),
  );
  await run(
    "invalid: unknown status",
    s.createTask(w.ann, { list: listId, title: "x", status: "later" }),
  );
  await run(
    "invalid: unknown priority",
    s.createTask(w.ann, { list: listId, title: "x", priority: "extreme" }),
  );
  await run("denied: other agent's tasks", s.tasks(w.bob, { agent: "ann" }));
  await run("tasks", s.tasks(w.ann));
  await run("tasks of one list", s.tasks(w.ann, { list: listId }));
  const page1 = await run("tasks page 1", s.tasks(w.ann, { limit: 1 }));
  expect(page1.data.next).toEqual(expect.any(String));
  await run("tasks page 2", s.tasks(w.ann, { limit: 1, cursor: page1.data.next }));
  await run("tasks by assignee", s.tasks(w.ann, { assignee: "bob" }));
  await run("tasks by priority", s.tasks(w.ann, { priority: "high" }));
  await run("tasks by due range", s.tasks(w.ann, { dueFrom: "2026-12-15", dueTo: "2026-12-31" }));
  await run("tasks by search", s.tasks(w.ann, { q: "MILK" }));
  await run("tasks by status", s.tasks(w.ann, { status: "in_progress" }));
  await run("get task", s.task(w.ann, taskId));
  await run(
    "update task",
    s.updateTask(w.ann, taskId, {
      title: "Buy oat milk",
      notes: "Barista",
      priority: "low",
      due: "2026-12-15",
    }),
  );
  await run("clear due and assignee", s.updateTask(w.ann, taskId, { due: null, assignee: null }));
  await run("assign again", s.updateTask(w.ann, taskId, { assignee: "ann", due: "2026-12-14" }));
  await run("done", s.done(w.ann, taskId));
  await run("open tasks after done", s.tasks(w.ann, { state: "open" }));
  await run("done tasks", s.tasks(w.ann, { state: "done" }));
  await run("done is idempotent", s.done(w.ann, taskId));
  await run("reopen", s.reopen(w.ann, taskId));
  await run(
    "deadlines of the assignee",
    s.deadlines(w.bob, { from: "2026-12-01", to: "2026-12-31" }),
  );
  await run(
    "deadlines of the organizer",
    s.deadlines(w.ann, { from: "2026-12-01", to: "2026-12-31" }),
  );
  await run("denied: other agent's deadlines", s.deadlines(w.bob, { agent: "ann" }));
  await run("member works on a shared task", s.updateTask(w.bob, bobId, { status: "in_progress" }));
  await run("member marks a shared task done", s.done(w.bob, bobId));
  await run("missing task", s.task(w.ann, "tk_missing"));
  await run("missing list", s.list(w.ann, "tl_missing"));

  // Membership removal takes the shared list away from Bob everywhere.
  await api(w.ann, "DELETE", `/v1/teams/${crew}/members/${w.bob.id}`);
  await run("removed member: list", s.list(w.bob, sharedId));
  await run("removed member: lists", s.lists(w.bob));
  await run("removed member: task", s.task(w.bob, bobId));
  await run("removed member: update", s.updateTask(w.bob, bobId, { title: "Still here?" }));
  await run(
    "removed member: deadlines",
    s.deadlines(w.bob, { from: "2026-12-01", to: "2026-12-31" }),
  );

  await run("delete task", s.deleteTask(w.ann, taskId));
  await run("deleted task is gone", s.task(w.ann, taskId));
  await run("delete list with tasks", s.deleteList(w.ann, sharedId));
  await run("delete list", s.deleteList(w.ann, listId));
  await run("lists at the end", s.lists(w.ann));
  return trace;
}

describe("Calendar and Tasks: API and CLI parity", () => {
  it("calendar: the API and the CLI give the same outcome for every step, denied cases included", async () => {
    const byApi = await calendarScenario(planningSurfaces[0]!);
    const apiMail = mailed();
    outbox.clear();
    const byCli = await calendarScenario(planningSurfaces[1]!);
    // The same guests are invited, told of the change and released, whichever interface the organizer used.
    expect(mailed()).toEqual(apiMail);
    expect(apiMail).toEqual(
      expect.arrayContaining([
        "outside@example.com | Invitation: Standup",
        "outside@example.com | Updated invitation: Standup (moved)",
      ]),
    );
    expect(byCli.map((x) => x.step)).toEqual(byApi.map((x) => x.step));
    for (const [i, row] of byApi.entries()) expect(byCli[i], row.step).toEqual(row);
    // The scenario really exercised both outcomes.
    expect(byApi.filter((x) => x.ok).length).toBeGreaterThanOrEqual(20);
    expect(new Set(byApi.filter((x) => !x.ok).map((x) => x.code))).toEqual(
      expect.objectContaining(
        new Set([
          "forbidden",
          "not_found",
          "invalid_request",
          "guest_cannot_edit",
          "organizer_cannot_respond",
        ]),
      ),
    );
  });

  it("tasks: the API and the CLI give the same outcome for every step, denied cases included", async () => {
    const [byApi, byCli] = [
      await tasksScenario(planningSurfaces[0]!),
      await tasksScenario(planningSurfaces[1]!),
    ];
    expect(byCli.map((x) => x.step)).toEqual(byApi.map((x) => x.step));
    for (const [i, row] of byApi.entries()) expect(byCli[i], row.step).toEqual(row);
    expect(byApi.filter((x) => x.ok).length).toBeGreaterThan(30);
    const codes = new Set(byApi.filter((x) => !x.ok).map((x) => x.code));
    for (const code of [
      "forbidden",
      "not_found",
      "invalid_request",
      "list_exists",
      "invalid_assignee",
    ]) {
      expect(codes.has(code)).toBe(true);
    }
  });
});

/** Every public operation of Calendar and Tasks and the surface method that drives it (both interfaces implement each one). */
const COVERED: Record<string, keyof PlanningSurface> = {
  "GET /v1/calendar/events": "events",
  "POST /v1/calendar/events": "createEvent",
  "GET /v1/calendar/events/{id}": "event",
  "PATCH /v1/calendar/events/{id}": "updateEvent",
  "DELETE /v1/calendar/events/{id}": "deleteEvent",
  "POST /v1/calendar/events/{id}/respond": "respond",
  "GET /v1/calendar/invitations": "invitations",
  "GET /v1/calendar/task-deadlines": "deadlines",
  "GET /v1/tasks/lists": "lists",
  "POST /v1/tasks/lists": "createList",
  "GET /v1/tasks/teams": "teams",
  "GET /v1/tasks/lists/{id}": "list",
  "PATCH /v1/tasks/lists/{id}": "renameList",
  "DELETE /v1/tasks/lists/{id}": "deleteList",
  "GET /v1/calendar/rsvp/{token}": "guestView",
  "POST /v1/calendar/rsvp/{token}": "guestAnswer",
  "GET /v1/tasks": "tasks",
  "POST /v1/tasks": "createTask",
  "GET /v1/tasks/{id}": "task",
  "PATCH /v1/tasks/{id}": "updateTask",
  "DELETE /v1/tasks/{id}": "deleteTask",
};

describe("coverage and CLI-only safeguards", () => {
  it("every Calendar and Tasks operation of the API has a surface in both interfaces", () => {
    const doc = apiDocument() as unknown as { paths: Record<string, Record<string, unknown>> };
    const served = Object.entries(doc.paths)
      .filter(([path]) => /^\/v1\/(calendar|tasks)(\/|$)/.test(path))
      .flatMap(([path, methods]) =>
        Object.keys(methods)
          .filter((m) => ["get", "post", "put", "patch", "delete"].includes(m))
          .map((m) => `${m.toUpperCase()} ${path}`),
      );
    expect(served.sort()).toEqual(Object.keys(COVERED).sort());
    for (const surface of planningSurfaces) {
      for (const method of Object.values(COVERED)) {
        expect(typeof surface[method], `${surface.name}.${String(method)}`).toBe("function");
      }
    }
    // done and reopen are the status change of the task update.
    for (const surface of planningSurfaces) {
      expect([typeof surface.done, typeof surface.reopen]).toEqual(["function", "function"]);
    }
  });

  it("the CLI asks for --yes before deleting a list and says when an update changes nothing", async () => {
    const w = await seedWorld();
    const list = (await api(w.ann, "POST", "/v1/tasks/lists", { name: "Keep" })).data.list
      .id as string;
    const task = (await api(w.ann, "POST", "/v1/tasks", { list, title: "Stay" })).data.task
      .id as string;
    expect(await cli(w.ann, "tasks", "lists", "delete", list)).toMatchObject({
      ok: false,
      exit: 1,
    });
    expect((await api(w.ann, "GET", `/v1/tasks/lists/${list}`)).ok).toBe(true);
    expect(await cli(w.ann, "tasks", "update", task)).toMatchObject({ ok: false, exit: 1 });
    const event = (
      await api(w.ann, "POST", "/v1/calendar/events", {
        title: "Same",
        start: at(14, 9),
        end: at(14, 10),
      })
    ).data.event.id as string;
    expect(await cli(w.ann, "calendar", "events", "update", event)).toMatchObject({
      ok: false,
      exit: 1,
    });
    // done and reopen are the status change of the task update.
    expect((await cli(w.ann, "tasks", "done", task)).data.task).toMatchObject({
      status: "done",
      done: true,
    });
    expect((await cli(w.ann, "tasks", "reopen", task)).data.task).toMatchObject({
      status: "todo",
      done: false,
    });
  });
});
