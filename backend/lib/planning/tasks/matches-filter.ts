import { dueWithin } from "./due-within";
import type { Priority } from "./rules";
import type { TaskRow } from "./task-row";

export type TaskFilter = {
  state?: "open" | "done" | "all" | undefined;
  status?: TaskRow["status"] | undefined;
  q?: string | undefined;
  priority?: Priority | undefined;
  dueFrom?: string | undefined;
  dueTo?: string | undefined;
  /** An agent's id, null for Unassigned, undefined for anyone. */
  assigneeId: string | null | undefined;
};

function inState(task: TaskRow, state: TaskFilter["state"]): boolean {
  if (state === "open") return task.status !== "done";
  return state !== "done" || task.status === "done";
}

function hasText(task: TaskRow, text: string | undefined): boolean {
  const needle = text?.trim().toLowerCase() ?? "";
  return `${task.title}\n${task.notes}`.toLowerCase().includes(needle);
}

/** Whether a task passes every filter that is set. */
export function matchesFilter(task: TaskRow, filter: TaskFilter): boolean {
  const { assigneeId } = filter;
  const fieldsMatch =
    (!filter.status || task.status === filter.status) &&
    (!filter.priority || task.priority === filter.priority) &&
    (assigneeId === undefined || task.assigneeAgentId === assigneeId);
  return (
    fieldsMatch &&
    inState(task, filter.state) &&
    dueWithin(task.dueDate, { from: filter.dueFrom, to: filter.dueTo }) &&
    hasText(task, filter.q)
  );
}
