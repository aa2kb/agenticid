import { expect } from "vitest";

import { call } from "./console-request";
import { response } from "./planning-response";

/** Members can read a list but may neither add a task nor change its status. */
export async function checkTaskReader(
  member: string,
  listId: string,
  taskId: string,
): Promise<void> {
  expect(
    response.tasks
      .parse((await call(member, `/api/tasks?agent=ann&list=${listId}`, { method: "GET" })).data)
      .tasks.map((task) => task.id),
  ).toEqual([taskId]);
  expect(
    (
      await call(member, `/api/tasks?agent=ann`, {
        method: "POST",
        body: { list: listId, title: "Nope" },
      })
    ).status,
  ).toBe(403);
  expect(
    (
      await call(member, `/api/tasks/${taskId}?agent=ann`, {
        method: "PATCH",
        body: { status: "done" },
      })
    ).status,
  ).toBe(403);
}
