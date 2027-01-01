import { describe, expect, it as base, vi } from "vitest";
import { z } from "zod";

import { apiDocument } from "@/server/api/app";

import { openOutbox } from "../../../support/mail-test";
import { planningSurfaces } from "../../../support/planning-surfaces";
import type { PlanningSurface } from "../../../support/planning-surfaces";
import { api, cli, seedWorld } from "../../../support/teams-world";
import { at } from "./at-time";
import { response } from "./planning-response";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/storage", async () => (await import("../../../support/storage")).voidStorageMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());

const it = base.extend("outbox", { auto: true }, openOutbox);

/** Every public operation of Calendar and Tasks and the surface method that drives it (both interfaces implement each one). */
const COVERED: Readonly<Record<string, keyof PlanningSurface>> = {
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

function checkOperationMap(): void {
  const doc = z
    .object({ paths: z.record(z.string(), z.record(z.string(), z.unknown())) })
    .parse(apiDocument());
  const served = Object.entries(doc.paths)
    .filter(([path]) => /^\/v1\/(calendar|tasks)(\/|$)/.test(path))
    .flatMap(([path, methods]) =>
      Object.keys(methods)
        .filter((method) => ["get", "post", "put", "patch", "delete"].includes(method))
        .map((method) => `${method.toUpperCase()} ${path}`),
    );
  expect(served.toSorted()).toEqual(Object.keys(COVERED).toSorted());
  for (const surface of planningSurfaces) {
    for (const method of Object.values(COVERED)) {
      expect(surface[method], `${surface.name}.${method}`).toBeTypeOf("function");
    }
  }
  // done and reopen are the status change of the task update.
  for (const surface of planningSurfaces) {
    expect([typeof surface.done, typeof surface.reopen]).toEqual(["function", "function"]);
  }
}

async function checkCliSafeguards(): Promise<void> {
  const world = await seedWorld();
  const list = response.list.parse(
    (await api(world.ann, "POST", "/v1/tasks/lists", { name: "Keep" })).data,
  ).list.id;
  const task = response.task.parse(
    (await api(world.ann, "POST", "/v1/tasks", { list, title: "Stay" })).data,
  ).task.id;
  expect(await cli(world.ann, "tasks", "lists", "delete", list)).toMatchObject({
    ok: false,
    exit: 1,
  });
  expect((await api(world.ann, "GET", `/v1/tasks/lists/${list}`)).ok).toBe(true);
  expect(await cli(world.ann, "tasks", "update", task)).toMatchObject({ ok: false, exit: 1 });
  const event = response.event.parse(
    (
      await api(world.ann, "POST", "/v1/calendar/events", {
        title: "Same",
        start: at(14, 9),
        end: at(14, 10),
      })
    ).data,
  ).event.id;
  expect(await cli(world.ann, "calendar", "events", "update", event)).toMatchObject({
    ok: false,
    exit: 1,
  });
  // done and reopen are the status change of the task update.
  expect(
    response.task.parse((await cli(world.ann, "tasks", "done", task)).data).task,
  ).toMatchObject({
    status: "done",
    done: true,
  });
  expect(
    response.task.parse((await cli(world.ann, "tasks", "reopen", task)).data).task,
  ).toMatchObject({
    status: "todo",
    done: false,
  });
}

describe("coverage and CLI-only safeguards", () => {
  it(
    "every Calendar and Tasks operation of the API has a surface in both interfaces",
    checkOperationMap,
  );

  it(
    "the CLI asks for --yes before deleting a list and says when an update changes nothing",
    checkCliSafeguards,
  );
});
