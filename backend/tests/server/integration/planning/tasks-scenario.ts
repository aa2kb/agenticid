import { expect } from "vitest";

import type { PlanningSurface } from "../../../support/planning-surfaces";
import { api } from "../../../support/teams-world";
import { createCrew } from "./create-crew";
import { invalidTasks } from "./invalid-tasks";
import { response } from "./planning-response";
import type { Step, Scenario } from "./planning-trace";
import { planningTrace } from "./planning-trace";

type Lists = { listId: string; sharedId: string };
type Tasks = { taskId: string; bobId: string };

async function createLists({ surface, run, world }: Scenario, crew: string): Promise<Lists> {
  const mine = await run(
    "create personal list",
    surface.createList(world.ann, { name: "Errands" }),
  );
  const listId = response.list.parse(mine.data).list.id;
  await run("duplicate list name", surface.createList(world.ann, { name: "errands" }));
  await run("blank list name", surface.createList(world.ann, { name: " " }));
  await run("share targets", surface.teams(world.ann));
  const shared = await run(
    "create shared list",
    surface.createList(world.ann, { name: "Launch", team: crew }),
  );
  const sharedId = response.list.parse(shared.data).list.id;
  await run(
    "denied: share with a team you are not in",
    surface.createList(world.cy, { name: "Crew", team: crew }),
  );
  await run(
    "share with All Agents",
    surface.createList(world.ann, { name: "Everyone", team: world.allAgents }),
  );
  await run("lists", surface.lists(world.ann));
  await run("get list", surface.list(world.ann, listId));
  await run("rename list", surface.renameList(world.ann, listId, "Chores"));
  await run("denied: other agent opens a personal list", surface.list(world.bob, listId));
  await run("denied: other agent's lists", surface.lists(world.bob, "ann"));
  await run(
    "denied: other agent renames a shared list",
    surface.renameList(world.bob, sharedId, "Renamed"),
  );
  await run("shared list is visible to a member", surface.lists(world.bob));

  return { listId, sharedId };
}

async function createTasks(
  { surface, run, world }: Scenario,
  { listId, sharedId }: Lists,
): Promise<Tasks> {
  const made = await run(
    "create task",
    surface.createTask(world.ann, {
      list: listId,
      title: "Buy milk",
      notes: "Oat",
      assignee: "ann",
      due: "2026-12-14",
      priority: "high",
    }),
  );
  const taskId = response.task.parse(made.data).task.id;
  await run(
    "create task with status",
    surface.createTask(world.ann, {
      list: listId,
      title: "Call",
      status: "in_progress",
      due: "2026-12-18",
    }),
  );
  const bobTask = await run(
    "create shared task for a member",
    surface.createTask(world.ann, {
      list: sharedId,
      title: "Ship",
      assignee: "bob",
      due: "2026-12-20",
    }),
  );
  const bobId = response.task.parse(bobTask.data).task.id;

  return { taskId, bobId };
}

async function filterTasks({ surface, run, world }: Scenario, listId: string): Promise<void> {
  await run("tasks", surface.tasks(world.ann));
  await run("tasks of one list", surface.tasks(world.ann, { list: listId }));
  const page1 = await run("tasks page 1", surface.tasks(world.ann, { limit: 1 }));
  const cursor = response.next.parse(page1.data).next;
  expect(cursor).toEqual(expect.any(String));
  await run("tasks page 2", surface.tasks(world.ann, { limit: 1, cursor }));
  await run("tasks by assignee", surface.tasks(world.ann, { assignee: "bob" }));
  await run("tasks by priority", surface.tasks(world.ann, { priority: "high" }));
  await run(
    "tasks by due range",
    surface.tasks(world.ann, { dueFrom: "2026-12-15", dueTo: "2026-12-31" }),
  );
  await run("tasks by search", surface.tasks(world.ann, { q: "MILK" }));
  await run("tasks by status", surface.tasks(world.ann, { status: "in_progress" }));
}

async function updateTasks(
  { surface, run, world }: Scenario,
  { taskId, bobId }: Tasks,
): Promise<void> {
  await run("get task", surface.task(world.ann, taskId));
  await run(
    "update task",
    surface.updateTask(world.ann, taskId, {
      title: "Buy oat milk",
      notes: "Barista",
      priority: "low",
      due: "2026-12-15",
    }),
  );
  await run(
    "clear due and assignee",
    surface.updateTask(world.ann, taskId, { due: null, assignee: null }),
  );
  await run(
    "assign again",
    surface.updateTask(world.ann, taskId, { assignee: "ann", due: "2026-12-14" }),
  );
  await run("done", surface.done(world.ann, taskId));
  await run("open tasks after done", surface.tasks(world.ann, { state: "open" }));
  await run("done tasks", surface.tasks(world.ann, { state: "done" }));
  await run("done is idempotent", surface.done(world.ann, taskId));
  await run("reopen", surface.reopen(world.ann, taskId));
  await run(
    "deadlines of the assignee",
    surface.deadlines(world.bob, { from: "2026-12-01", to: "2026-12-31" }),
  );
  await run(
    "deadlines of the organizer",
    surface.deadlines(world.ann, { from: "2026-12-01", to: "2026-12-31" }),
  );
  await run("denied: other agent's deadlines", surface.deadlines(world.bob, { agent: "ann" }));
  await run(
    "member works on a shared task",
    surface.updateTask(world.bob, bobId, { status: "in_progress" }),
  );
  await run("member marks a shared task done", surface.done(world.bob, bobId));
  await run("missing task", surface.task(world.ann, "tk_missing"));
  await run("missing list", surface.list(world.ann, "tl_missing"));
}

/** Exercise personal and shared lists, task updates, deadlines and immediate access revocation. */
export async function tasksScenario(surface: PlanningSurface): Promise<Step[]> {
  const scenario = await planningTrace(surface);
  const { world, run, trace } = scenario;
  const crew = await createCrew(world);
  const lists = await createLists(scenario, crew);
  const { listId, sharedId } = lists;
  const tasks = await createTasks(scenario, lists);
  const { taskId, bobId } = tasks;
  await invalidTasks(scenario, lists);
  await filterTasks(scenario, listId);
  await updateTasks(scenario, tasks);
  // Membership removal takes the shared list away from Bob everywhere.
  await api(world.ann, "DELETE", `/v1/teams/${crew}/members/${world.bob.id}`);
  await run("removed member: list", surface.list(world.bob, sharedId));
  await run("removed member: lists", surface.lists(world.bob));
  await run("removed member: task", surface.task(world.bob, bobId));
  await run(
    "removed member: update",
    surface.updateTask(world.bob, bobId, { title: "Still here?" }),
  );
  await run(
    "removed member: deadlines",
    surface.deadlines(world.bob, { from: "2026-12-01", to: "2026-12-31" }),
  );

  await run("delete task", surface.deleteTask(world.ann, taskId));
  await run("deleted task is gone", surface.task(world.ann, taskId));
  await run("delete list with tasks", surface.deleteList(world.ann, sharedId));
  await run("delete list", surface.deleteList(world.ann, listId));
  await run("lists at the end", surface.lists(world.ann));
  return trace;
}
