import type { Scenario } from "./planning-trace";

/** Record denied task assignments and malformed input on both interfaces. */
export async function invalidTasks(
  { surface, run, world }: Scenario,
  { listId, sharedId }: { listId: string; sharedId: string },
): Promise<void> {
  await run(
    "denied: assignee outside the list",
    surface.createTask(world.ann, { list: sharedId, title: "Ship 2", assignee: "cy" }),
  );
  await run(
    "denied: assignee on a personal list",
    surface.createTask(world.ann, { list: listId, title: "x", assignee: "bob" }),
  );
  await run(
    "denied: other agent adds to a personal list",
    surface.createTask(world.bob, { list: listId, title: "Sneak" }),
  );
  await run("invalid: blank title", surface.createTask(world.ann, { list: listId, title: " " }));
  await run(
    "invalid: impossible due date",
    surface.createTask(world.ann, { list: listId, title: "x", due: "2026-02-30" }),
  );
  await run(
    "invalid: unknown status",
    surface.createTask(world.ann, { list: listId, title: "x", status: "later" }),
  );
  await run(
    "invalid: unknown priority",
    surface.createTask(world.ann, { list: listId, title: "x", priority: "extreme" }),
  );
  await run("denied: other agent's tasks", surface.tasks(world.bob, { agent: "ann" }));
}
