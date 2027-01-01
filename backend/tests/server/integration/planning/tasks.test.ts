import { describe, expect, it as base, vi } from "vitest";

import { openOutbox } from "../../../support/mail-test";
import { api, seedWorld } from "../../../support/teams-world";
import type { World } from "../../../support/teams-world";
import { createCrew } from "./create-crew";
import { response } from "./planning-response";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/storage", async () => (await import("../../../support/storage")).voidStorageMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());

const it = base.extend("outbox", { auto: true }, openOutbox);

async function checkPersonalLimits(world: World, list: { id: string }): Promise<void> {
  expect((await api(world.ann, "POST", "/v1/tasks/lists", { name: "errands" })).code).toBe(
    "list_exists",
  );
  expect((await api(world.bob, "GET", `/v1/tasks/lists/${list.id}`)).status).toBe(404);
  expect(
    (await api(world.bob, "POST", "/v1/tasks", { list: list.id, title: "Sneak" })).status,
  ).toBe(404);
  expect((await api(world.bob, "GET", "/v1/tasks?agent=ann")).status).toBe(403);
  expect((await api(world.ann, "POST", "/v1/tasks", { list: list.id, title: " " })).status).toBe(
    400,
  );
  expect(
    (
      await api(world.ann, "POST", "/v1/tasks", {
        list: list.id,
        title: "x",
        dueDate: "2026-02-30",
      })
    ).status,
  ).toBe(400);
  expect(
    (await api(world.ann, "POST", "/v1/tasks", { list: list.id, title: "x", assignee: "bob" }))
      .code,
  ).toBe("invalid_assignee");
}

async function checkRemoval(world: World, teamId: string, taskId: string): Promise<void> {
  // Bob is removed: the list, its tasks and his deadline disappear at once.
  expect(
    (await api(world.ann, "DELETE", `/v1/teams/${teamId}/members/${world.bob.id}`)).status,
  ).toBe(200);
  expect((await api(world.bob, "GET", `/v1/tasks/${taskId}`)).status).toBe(404);
  expect(
    response.lists.parse((await api(world.bob, "GET", "/v1/tasks/lists")).data).lists,
  ).toHaveLength(0);
  expect(
    response.deadlines.parse((await api(world.bob, "GET", "/v1/calendar/task-deadlines")).data)
      .deadlines,
  ).toHaveLength(0);
}

async function personalTasks(): Promise<void> {
  const world = await seedWorld();
  const list = response.list.parse(
    (await api(world.ann, "POST", "/v1/tasks/lists", { name: "Errands" })).data,
  ).list;
  expect(list).toMatchObject({ name: "Errands", access: "personal", team: null, openCount: 0 });

  await checkPersonalLimits(world, list);
  const task = response.task.parse(
    (
      await api(world.ann, "POST", "/v1/tasks", {
        list: list.id,
        title: "Buy milk",
        assignee: "ann",
        dueDate: "2026-12-14",
        priority: "high",
      })
    ).data,
  ).task;
  expect(task).toMatchObject({
    title: "Buy milk",
    status: "todo",
    priority: "high",
    dueDate: "2026-12-14",
    assignee: { slug: "ann" },
    done: false,
  });
  expect(
    response.task.parse(
      (await api(world.ann, "PATCH", `/v1/tasks/${task.id}`, { status: "done" })).data,
    ).task,
  ).toMatchObject({ done: true, status: "done" });
  expect(
    response.tasks.parse((await api(world.ann, "GET", "/v1/tasks?state=open")).data).tasks,
  ).toHaveLength(0);
  expect(
    response.tasks.parse((await api(world.ann, "GET", "/v1/tasks?state=done&q=MILK")).data).tasks,
  ).toHaveLength(1);
  expect(
    response.task.parse(
      (await api(world.ann, "PATCH", `/v1/tasks/${task.id}`, { status: "todo" })).data,
    ).task.completedAt,
  ).toBeNull();
  expect(
    response.lists.parse((await api(world.ann, "GET", "/v1/tasks/lists")).data).lists[0]?.openCount,
  ).toBe(1);
}

async function sharedTasks(): Promise<void> {
  const world = await seedWorld();

  const teamId = await createCrew(world);
  expect(
    (await api(world.cy, "POST", "/v1/tasks/lists", { name: "Crew", team: teamId })).status,
  ).toBe(403);
  const list = response.list.parse(
    (await api(world.ann, "POST", "/v1/tasks/lists", { name: "Launch", team: teamId })).data,
  ).list;
  expect(list).toMatchObject({ access: "shared", team: { id: teamId, name: "Crew" } });
  expect((await api(world.bob, "GET", `/v1/tasks/lists/${list.id}`)).status).toBe(200);
  expect((await api(world.cy, "GET", `/v1/tasks/lists/${list.id}`)).status).toBe(404);
  expect(
    (await api(world.ann, "POST", "/v1/tasks", { list: list.id, title: "Ship", assignee: "cy" }))
      .code,
  ).toBe("invalid_assignee");
  const task = response.task.parse(
    (
      await api(world.ann, "POST", "/v1/tasks", {
        list: list.id,
        title: "Ship",
        assignee: "bob",
        dueDate: "2026-12-20",
      })
    ).data,
  ).task;
  expect(
    response.deadlines.parse(
      (await api(world.bob, "GET", "/v1/calendar/task-deadlines?from=2026-12-01&to=2026-12-31"))
        .data,
    ).deadlines,
  ).toMatchObject([{ taskId: task.id, date: "2026-12-20", list: { name: "Launch" } }]);
  expect(
    response.task.parse(
      (await api(world.bob, "PATCH", `/v1/tasks/${task.id}`, { status: "in_progress" })).data,
    ).task.status,
  ).toBe("in_progress");
  expect(
    (await api(world.bob, "PATCH", `/v1/tasks/lists/${list.id}`, { name: "Renamed" })).status,
  ).toBe(403);

  await checkRemoval(world, teamId, task.id);
  // All Agents lists are open to everyone.
  const open = response.list.parse(
    (await api(world.ann, "POST", "/v1/tasks/lists", { name: "Everyone", team: world.allAgents }))
      .data,
  ).list;
  expect((await api(world.cy, "GET", `/v1/tasks/lists/${open.id}`)).status).toBe(200);
  expect((await api(world.ann, "DELETE", `/v1/tasks/lists/${open.id}`)).data).toMatchObject({
    tasksRemoved: 0,
  });
}

describe("task lists and tasks", () => {
  it("keeps personal lists private and validates tasks", personalTasks);

  it("shares a list with a team, follows membership changes, and limits assignees", sharedTasks);
});
