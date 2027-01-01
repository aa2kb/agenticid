/**
 * Calendar and Tasks API: times and validation, organizer and guest rules, privacy between agents, list and team
 * access (including membership changes), and activity. Every scenario builds its own workspace.
 */
import { agentTeamMembers } from "@schema";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "void/db";
import { createEmailTestHarness } from "void/email/testing";

import { api, seedWorld } from "../support/teams-world";

vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());
vi.mock("void/storage", async () => (await import("../support/storage")).voidStorageMock());
vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());

let outbox: ReturnType<typeof createEmailTestHarness>;
beforeEach(() => {
  outbox = createEmailTestHarness();
});
afterEach(() => outbox.dispose());

const event = (extra: Record<string, unknown> = {}) => ({
  title: "Standup",
  start: "2026-12-14T09:00:00+04:00",
  end: "2026-12-14T09:30:00+04:00",
  ...extra,
});

describe("calendar events", () => {
  it("creates, reads, edits and deletes an event, keeping times in Dubai time", async () => {
    const w = await seedWorld();
    const made = await api(
      w.ann,
      "POST",
      "/v1/calendar/events",
      event({ location: "https://meet.example/x", notes: "Weekly" }),
    );
    expect(made.status).toBe(201);
    const id = made.data.event.id as string;
    expect(made.data.event).toMatchObject({
      title: "Standup",
      start: "2026-12-14T09:00:00+04:00",
      end: "2026-12-14T09:30:00+04:00",
      allDay: false,
      repeat: "none",
      role: "organizer",
      can: { edit: true, delete: true, respond: false },
    });
    // The same instant written in UTC reads back in Dubai time, across the date boundary.
    const late = await api(
      w.ann,
      "POST",
      "/v1/calendar/events",
      event({ title: "Late", start: "2026-12-14T21:00:00Z", end: "2026-12-14T22:00:00Z" }),
    );
    expect(late.data.event).toMatchObject({
      start: "2026-12-15T01:00:00+04:00",
      end: "2026-12-15T02:00:00+04:00",
    });
    const patched = await api(w.ann, "PATCH", `/v1/calendar/events/${id}`, {
      start: "2026-12-14T10:00:00+04:00",
    });
    expect(patched.data.event).toMatchObject({
      start: "2026-12-14T10:00:00+04:00",
      end: "2026-12-14T10:30:00+04:00",
    });
    const list = await api(w.ann, "GET", "/v1/calendar/events?from=2026-12-14&to=2026-12-16");
    expect(list.data.events.map((e: { title: string }) => e.title)).toEqual(["Standup", "Late"]);
    expect(await api(w.ann, "DELETE", `/v1/calendar/events/${id}`)).toMatchObject({
      status: 200,
      data: { occurrencesRemoved: false },
    });
    expect((await api(w.ann, "GET", `/v1/calendar/events/${id}`)).status).toBe(404);
  });

  it("validates the time range, all-day events and field limits", async () => {
    const w = await seedWorld();
    expect(
      (await api(w.ann, "POST", "/v1/calendar/events", event({ end: "2026-12-14T09:00:00+04:00" })))
        .code,
    ).toBe("invalid_request");
    expect(
      (await api(w.ann, "POST", "/v1/calendar/events", event({ end: "2026-12-14T08:00:00+04:00" })))
        .data.error.message,
    ).toContain("End must be after start");
    expect(
      (
        await api(
          w.ann,
          "POST",
          "/v1/calendar/events",
          event({ start: "2026-02-31T09:00:00+04:00" }),
        )
      ).status,
    ).toBe(400);
    expect((await api(w.ann, "POST", "/v1/calendar/events", event({ title: "  " }))).status).toBe(
      400,
    );
    expect(
      (await api(w.ann, "POST", "/v1/calendar/events", event({ guests: ["nope"] }))).data.error
        .message,
    ).toContain("not an email");
    const days = await api(w.ann, "POST", "/v1/calendar/events", {
      title: "Offsite",
      allDay: true,
      start: "2026-12-20",
      end: "2026-12-22",
    });
    expect(days.data.event).toMatchObject({ allDay: true, start: "2026-12-20", end: "2026-12-22" });
    expect(
      (
        await api(w.ann, "POST", "/v1/calendar/events", {
          title: "x",
          allDay: true,
          start: "2026-12-20",
          end: "2026-12-19",
        })
      ).status,
    ).toBe(400);
    // The multi-day event shows in a range that starts on its last day.
    expect(
      (await api(w.ann, "GET", "/v1/calendar/events?from=2026-12-22&to=2026-12-23")).data.events,
    ).toHaveLength(1);
    expect(
      (await api(w.ann, "GET", "/v1/calendar/events?from=2026-12-23&to=2026-12-24")).data.events,
    ).toHaveLength(0);
  });

  it("repeating events come once and say what deleting does", async () => {
    const w = await seedWorld();
    const made = await api(w.ann, "POST", "/v1/calendar/events", event({ repeat: "weekly" }));
    expect(
      (await api(w.ann, "GET", "/v1/calendar/events?from=2027-03-01&to=2027-03-08")).data.events,
    ).toHaveLength(1);
    expect(await api(w.ann, "DELETE", `/v1/calendar/events/${made.data.event.id}`)).toMatchObject({
      data: { repeat: "weekly", occurrencesRemoved: true },
    });
  });

  it("invites agents of the workspace; guests answer but cannot edit, and the calendar stays private", async () => {
    const w = await seedWorld();
    const bobAddress = `bob.${w.suffix}-co@mail.agenticid.cloud`;
    const made = await api(
      w.ann,
      "POST",
      "/v1/calendar/events",
      event({ guests: [bobAddress.toUpperCase(), "outside@example.com", bobAddress] }),
    );
    const id = made.data.event.id as string;
    expect(made.data.event.guests).toMatchObject([
      { email: bobAddress, agent: { slug: "bob" }, response: "needs_response", delivery: "agent" },
      { email: "outside@example.com", agent: null, delivery: "emailed" },
    ]);
    // Bob sees an invitation, not Ann's calendar.
    const invites = await api(
      w.bob,
      "GET",
      "/v1/calendar/invitations?from=2026-12-14&to=2026-12-15",
    );
    expect(invites.data.events.map((e: { id: string }) => e.id)).toEqual([id]);
    expect((await api(w.bob, "GET", `/v1/calendar/events/${id}`)).data.event).toMatchObject({
      role: "guest",
      response: "needs_response",
      can: { edit: false, delete: false, respond: true },
    });
    expect((await api(w.bob, "GET", "/v1/calendar/events?agent=ann")).status).toBe(403);
    expect((await api(w.cy, "GET", `/v1/calendar/events/${id}`)).status).toBe(404);
    expect(
      (await api(w.cy, "POST", `/v1/calendar/events/${id}/respond`, { response: "accepted" }))
        .status,
    ).toBe(404);
    // A guest cannot change or delete the organizer's event.
    expect(
      (await api(w.bob, "PATCH", `/v1/calendar/events/${id}`, { title: "Mine now" })).code,
    ).toBe("guest_cannot_edit");
    expect((await api(w.bob, "DELETE", `/v1/calendar/events/${id}`)).code).toBe(
      "guest_cannot_edit",
    );
    // Answering, answering again, and the organizer cannot answer.
    expect(
      (await api(w.bob, "POST", `/v1/calendar/events/${id}/respond`, { response: "tentative" }))
        .data.event.response,
    ).toBe("tentative");
    expect(
      (await api(w.bob, "POST", `/v1/calendar/events/${id}/respond`, { response: "accepted" })).data
        .event.response,
    ).toBe("accepted");
    expect(
      (await api(w.ann, "POST", `/v1/calendar/events/${id}/respond`, { response: "accepted" }))
        .code,
    ).toBe("organizer_cannot_respond");
    expect(
      (await api(w.ann, "GET", `/v1/calendar/events/${id}`)).data.event.guests[0].response,
    ).toBe("accepted");
    // Moving the event asks guests again.
    await api(w.ann, "PATCH", `/v1/calendar/events/${id}`, { start: "2026-12-15T09:00:00+04:00" });
    expect(
      (
        await api(
          w.bob,
          "GET",
          "/v1/calendar/invitations?response=needs_response&from=2026-12-14&to=2026-12-20",
        )
      ).data.events,
    ).toHaveLength(1);
    // The organizer cannot invite itself.
    expect(
      (
        await api(
          w.ann,
          "POST",
          "/v1/calendar/events",
          event({ guests: [`ann.${w.suffix}-co@mail.agenticid.cloud`] }),
        )
      ).status,
    ).toBe(400);
    // Deleting removes the invitation.
    await api(w.ann, "DELETE", `/v1/calendar/events/${id}`);
    expect((await api(w.bob, "GET", `/v1/calendar/events/${id}`)).status).toBe(404);
  });

  it("lets a workspace admin open and change any calendar, and no other agent", async () => {
    const w = await seedWorld();
    const made = await api(w.boss, "POST", "/v1/calendar/events?agent=ann", event());
    expect(made.status).toBe(201);
    expect(made.data.event.organizer.slug).toBe("ann");
    expect(
      (await api(w.ann, "GET", "/v1/calendar/events?from=2026-12-14&to=2026-12-15")).data.events,
    ).toHaveLength(1);
    expect((await api(w.cy, "POST", "/v1/calendar/events?agent=ann", event())).status).toBe(403);
    expect((await api(w.cy, "GET", "/v1/calendar/events?agent=nobody")).status).toBe(403);
    expect((await api(w.boss, "GET", "/v1/calendar/events?agent=nobody")).status).toBe(404);
  });
});

describe("task lists and tasks", () => {
  it("keeps personal lists private and validates tasks", async () => {
    const w = await seedWorld();
    const list = (await api(w.ann, "POST", "/v1/tasks/lists", { name: "Errands" })).data.list;
    expect(list).toMatchObject({ name: "Errands", access: "personal", team: null, openCount: 0 });
    expect((await api(w.ann, "POST", "/v1/tasks/lists", { name: "errands" })).code).toBe(
      "list_exists",
    );
    expect((await api(w.bob, "GET", `/v1/tasks/lists/${list.id}`)).status).toBe(404);
    expect((await api(w.bob, "POST", "/v1/tasks", { list: list.id, title: "Sneak" })).status).toBe(
      404,
    );
    expect((await api(w.bob, "GET", "/v1/tasks?agent=ann")).status).toBe(403);
    expect((await api(w.ann, "POST", "/v1/tasks", { list: list.id, title: " " })).status).toBe(400);
    expect(
      (await api(w.ann, "POST", "/v1/tasks", { list: list.id, title: "x", dueDate: "2026-02-30" }))
        .status,
    ).toBe(400);
    expect(
      (await api(w.ann, "POST", "/v1/tasks", { list: list.id, title: "x", assignee: "bob" })).code,
    ).toBe("invalid_assignee");
    const task = (
      await api(w.ann, "POST", "/v1/tasks", {
        list: list.id,
        title: "Buy milk",
        assignee: "ann",
        dueDate: "2026-12-14",
        priority: "high",
      })
    ).data.task;
    expect(task).toMatchObject({
      title: "Buy milk",
      status: "todo",
      priority: "high",
      dueDate: "2026-12-14",
      assignee: { slug: "ann" },
      done: false,
    });
    expect(
      (await api(w.ann, "PATCH", `/v1/tasks/${task.id}`, { status: "done" })).data.task,
    ).toMatchObject({ done: true, status: "done" });
    expect((await api(w.ann, "GET", "/v1/tasks?state=open")).data.tasks).toHaveLength(0);
    expect((await api(w.ann, "GET", "/v1/tasks?state=done&q=MILK")).data.tasks).toHaveLength(1);
    expect(
      (await api(w.ann, "PATCH", `/v1/tasks/${task.id}`, { status: "todo" })).data.task.completedAt,
    ).toBeNull();
    expect((await api(w.ann, "GET", "/v1/tasks/lists")).data.lists[0].openCount).toBe(1);
  });

  it("shares a list with a team, follows membership changes, and limits assignees", async () => {
    const w = await seedWorld();
    const team = (await api(w.ann, "POST", "/v1/teams", { name: "Crew" })).data.team;
    await db.insert(agentTeamMembers).values({
      workspaceId: w.workspaceId,
      teamId: team.id,
      agentId: w.bob.id,
      role: "member",
      createdAt: new Date(),
    });
    expect(
      (await api(w.cy, "POST", "/v1/tasks/lists", { name: "Crew", team: team.id })).status,
    ).toBe(403);
    const list = (await api(w.ann, "POST", "/v1/tasks/lists", { name: "Launch", team: team.id }))
      .data.list;
    expect(list).toMatchObject({ access: "shared", team: { id: team.id, name: "Crew" } });
    expect((await api(w.bob, "GET", `/v1/tasks/lists/${list.id}`)).status).toBe(200);
    expect((await api(w.cy, "GET", `/v1/tasks/lists/${list.id}`)).status).toBe(404);
    expect(
      (await api(w.ann, "POST", "/v1/tasks", { list: list.id, title: "Ship", assignee: "cy" }))
        .code,
    ).toBe("invalid_assignee");
    const task = (
      await api(w.ann, "POST", "/v1/tasks", {
        list: list.id,
        title: "Ship",
        assignee: "bob",
        dueDate: "2026-12-20",
      })
    ).data.task;
    expect(
      (await api(w.bob, "GET", "/v1/calendar/task-deadlines?from=2026-12-01&to=2026-12-31")).data
        .deadlines,
    ).toMatchObject([{ taskId: task.id, date: "2026-12-20", list: { name: "Launch" } }]);
    expect(
      (await api(w.bob, "PATCH", `/v1/tasks/${task.id}`, { status: "in_progress" })).data.task
        .status,
    ).toBe("in_progress");
    expect(
      (await api(w.bob, "PATCH", `/v1/tasks/lists/${list.id}`, { name: "Renamed" })).status,
    ).toBe(403);
    // Bob is removed: the list, its tasks and his deadline disappear at once.
    expect((await api(w.ann, "DELETE", `/v1/teams/${team.id}/members/${w.bob.id}`)).status).toBe(
      200,
    );
    expect((await api(w.bob, "GET", `/v1/tasks/${task.id}`)).status).toBe(404);
    expect((await api(w.bob, "GET", "/v1/tasks/lists")).data.lists).toHaveLength(0);
    expect((await api(w.bob, "GET", "/v1/calendar/task-deadlines")).data.deadlines).toHaveLength(0);
    // All Agents lists are open to everyone.
    const open = (
      await api(w.ann, "POST", "/v1/tasks/lists", { name: "Everyone", team: w.allAgents })
    ).data.list;
    expect((await api(w.cy, "GET", `/v1/tasks/lists/${open.id}`)).status).toBe(200);
    expect((await api(w.ann, "DELETE", `/v1/tasks/lists/${open.id}`)).data).toMatchObject({
      tasksRemoved: 0,
    });
  });
});

describe("profile activity", () => {
  it("shows calendar and task actions only to those who may open the record", async () => {
    const w = await seedWorld();
    const team = (await api(w.ann, "POST", "/v1/teams", { name: "Crew" })).data.team;
    await db.insert(agentTeamMembers).values({
      workspaceId: w.workspaceId,
      teamId: team.id,
      agentId: w.bob.id,
      role: "member",
      createdAt: new Date(),
    });
    const shared = (await api(w.ann, "POST", "/v1/tasks/lists", { name: "Launch", team: team.id }))
      .data.list;
    const mine = (await api(w.ann, "POST", "/v1/tasks/lists", { name: "Private" })).data.list;
    await api(w.ann, "POST", "/v1/tasks", { list: shared.id, title: "Shared job" });
    await api(w.ann, "POST", "/v1/tasks", { list: mine.id, title: "Secret job" });
    const ev = (
      await api(w.ann, "POST", "/v1/calendar/events", event({ title: "Private meeting" }))
    ).data.event;
    const titles = async (who: { key: string }, type?: string) =>
      (
        (await api(who, "GET", `/v1/agents/ann/activity${type ? `?type=${type}` : ""}`)).data
          .events ?? []
      ).map((e: { title: string }) => e.title);
    expect(await titles(w.ann, "tasks")).toEqual(
      expect.arrayContaining(["Created task: Shared job", "Created task: Secret job"]),
    );
    expect(await titles(w.bob, "tasks")).toEqual(
      expect.arrayContaining(["Created task: Shared job", "Created list: Launch"]),
    );
    expect(await titles(w.bob, "tasks")).not.toContain("Created task: Secret job");
    expect(await titles(w.cy, "tasks")).toEqual([]);
    expect(await titles(w.bob, "calendar")).toEqual([]);
    expect(await titles(w.ann, "calendar")).toEqual(["Created event: Private meeting"]);
    expect(await titles(w.boss, "calendar")).toEqual(["Created event: Private meeting"]);
    // Counts follow the same filter.
    expect((await api(w.bob, "GET", "/v1/agents/ann/profile")).data.counts).toMatchObject({
      calendar: 0,
      tasks: 2,
    });
    expect((await api(w.ann, "GET", "/v1/agents/ann/profile")).data.counts).toMatchObject({
      calendar: 1,
      tasks: 4,
    });
    // Deleted records leave the activity.
    await api(w.ann, "DELETE", `/v1/calendar/events/${ev.id}`);
    expect(await titles(w.ann, "calendar")).toEqual([]);
    // Bob leaves: the shared task activity goes with the access.
    await api(w.ann, "DELETE", `/v1/teams/${team.id}/members/${w.bob.id}`);
    expect(await titles(w.bob, "tasks")).toEqual([]);
  });
});
