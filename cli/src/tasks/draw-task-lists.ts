import type { TaskList } from "@/lib/api/operations";

import { drawList } from "../output/draw-list";

function drawTaskList({ id, name, access, team, openCount, taskCount }: TaskList): string[] {
  const shared = access === "shared" ? `shared: ${team?.name ?? ""}` : "personal";
  return [id, name, shared, String(openCount), String(taskCount)];
}

/** Draws task lists with how many tasks each one has. */
export function drawTaskLists(lists: readonly TaskList[]): string {
  const rows = lists.map((list) => drawTaskList(list));
  return drawList({ rows, header: ["ID", "NAME", "ACCESS", "OPEN", "TASKS"], empty: "No lists" });
}
