/** The console reaches Calendar and Tasks through /api/calendar and /api/tasks: the same rules as the agent API, for a signed-in member. */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { testEnv } from "../../../support/clerk";
import { installMemoryDrive } from "../../../support/stores";
import { checkTaskReader } from "./check-task-reader";
import { call } from "./console-request";
import { consoleSession } from "./console-session";
import { response } from "./planning-response";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());
vi.mock("@clerk/backend", async (original) =>
  (await import("../../../support/clerk-backend")).clerkBackendMock(await original()),
);
beforeEach(() => {
  testEnv.WORKSPACE_CREATORS = "*";
  installMemoryDrive();
});

const event = {
  title: "Standup",
  start: "2026-12-14T09:00:00+04:00",
  end: "2026-12-14T09:30:00+04:00",
};

async function checkReadOnlyCalendar(member: string, id: string): Promise<void> {
  // Reading as a read-only member works; every change is refused.
  expect(
    (await call(member, `/api/calendar/events/${id}?agent=ann`, { method: "GET" })).status,
  ).toBe(200);
  expect(
    (await call(member, "/api/calendar/events?agent=ann", { method: "POST", body: event })).status,
  ).toBe(403);
  expect(
    (
      await call(member, `/api/calendar/events/${id}?agent=ann`, {
        method: "PATCH",
        body: { title: "Changed" },
      })
    ).status,
  ).toBe(403);
  expect(
    (await call(member, `/api/calendar/events/${id}?agent=ann`, { method: "DELETE" })).status,
  ).toBe(403);
}

async function checkDeadlineOverlay(admin: string, taskId: string): Promise<void> {
  expect(
    response.deadlines
      .parse(
        (
          await call(
            admin,
            `/api/calendar/task-deadlines?agent=ann&from=2026-12-01&to=2026-12-31`,
            { method: "GET" },
          )
        ).data,
      )
      .deadlines.map((deadline) => deadline.taskId),
  ).toEqual([taskId]);
  expect(
    response.task.parse(
      (
        await call(admin, `/api/tasks/${taskId}?agent=ann`, {
          method: "PATCH",
          body: { status: "done" },
        })
      ).data,
    ).task.status,
  ).toBe("done");
  expect(
    response.deadlines.parse(
      (
        await call(admin, `/api/calendar/task-deadlines?agent=ann&from=2026-12-01&to=2026-12-31`, {
          method: "GET",
        })
      ).data,
    ).deadlines,
  ).toEqual([]);
}

async function checkIsolation(admin: string, other: string, id: string): Promise<void> {
  // Another agent's calendar is a different calendar, and another workspace sees nothing of it.
  expect(
    response.events.parse(
      (
        await call(admin, "/api/calendar/events?agent=bob&from=2026-12-01&to=2026-12-31", {
          method: "GET",
        })
      ).data,
    ).events,
  ).toEqual([]);
  expect(
    (await call(other, `/api/calendar/events/${id}?agent=ann`, { method: "GET" })).status,
  ).toBeGreaterThanOrEqual(400);
}

describe("the console's Calendar routes", () => {
  it("lets an admin run an agent's calendar, lets a read-only member look only, and shuts everyone else out", async () => {
    const world = await consoleSession();
    const other = await consoleSession();
    expect((await call("", "/api/calendar/events?agent=ann", { method: "GET" })).status).toBe(401);
    const made = await call(world.admin, "/api/calendar/events?agent=ann", {
      method: "POST",
      body: event,
    });
    expect(made.status).toBe(201);
    const id = response.event.parse(made.data).event.id;
    const listed = await call(
      world.admin,
      "/api/calendar/events?agent=ann&from=2026-12-01&to=2026-12-31",
      { method: "GET" },
    );
    expect(response.events.parse(listed.data).events.map((entry) => entry.id)).toEqual([id]);

    await checkReadOnlyCalendar(world.member, id);
    await checkIsolation(world.admin, other.admin, id);
    // A change must come from the app itself.
    expect(
      (
        await call(world.admin, `/api/calendar/events/${id}?agent=ann`, {
          method: "DELETE",
          headers: {
            origin: "https://evil.example.com",
          },
        })
      ).status,
    ).toBe(403);
    // The deadline overlay answers for the same agent and stays empty until tasks exist.
    expect(
      response.deadlines.parse(
        (
          await call(
            world.admin,
            "/api/calendar/task-deadlines?agent=ann&from=2026-12-01&to=2026-12-31",
            { method: "GET" },
          )
        ).data,
      ).deadlines,
    ).toEqual([]);
    expect(
      (await call(world.admin, `/api/calendar/events/${id}?agent=ann`, { method: "DELETE" })).ok,
    ).toBe(true);
  });
});

describe("the console's Tasks routes", () => {
  it("keeps lists and tasks to the signed-in admin, read-only for members, and feeds the deadline overlay", async () => {
    const world = await consoleSession();
    const other = await consoleSession();
    const list = await call(world.admin, "/api/tasks/lists?agent=ann", {
      method: "POST",
      body: { name: "Launch" },
    });
    expect(list.status).toBe(201);
    const listId = response.list.parse(list.data).list.id;
    const made = await call(world.admin, `/api/tasks?agent=ann`, {
      method: "POST",
      body: {
        list: listId,
        title: "Ship it",
        assignee: "ann",
        dueDate: "2026-12-15",
      },
    });
    expect(made.status).toBe(201);
    const taskId = response.task.parse(made.data).task.id;
    await checkTaskReader(world.member, listId, taskId);

    await checkDeadlineOverlay(world.admin, taskId);
    expect(
      (await call(other.admin, `/api/tasks/${taskId}?agent=ann`, { method: "GET" })).status,
    ).toBeGreaterThanOrEqual(400);
    // A personal list takes only its owner or nobody.
    expect(
      response.error.parse(
        (
          await call(world.admin, `/api/tasks?agent=ann`, {
            method: "POST",
            body: {
              list: listId,
              title: "Wrong",
              assignee: "bob",
            },
          })
        ).data,
      ).error.code,
    ).toBe("invalid_assignee");
  });
});
