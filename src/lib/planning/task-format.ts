/** How tasks read on screen: labels, due dates and the rules for what shows in a list. */
import { dayOf } from "./time";
import type { TaskPriority, TaskRecord, TaskStatus } from "./types";

export const STATUS_LABELS: Record<TaskStatus, string> = {
  todo: "To do",
  in_progress: "In progress",
  done: "Done",
};
export const PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: "Low",
  normal: "Normal",
  high: "High",
  urgent: "Urgent",
};
export const STATUSES = Object.keys(STATUS_LABELS) as TaskStatus[];
export const PRIORITIES = Object.keys(PRIORITY_LABELS) as TaskPriority[];

export type StateFilter = "open" | "done" | "all";
export const FILTER_LABELS: Record<StateFilter, string> = {
  open: "Open",
  done: "Done",
  all: "All",
};

const dueFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
export const dueText = (day: string | null) =>
  day ? dueFormat.format(new Date(`${day}T00:00:00Z`)) : "No due date";
export const isOverdue = (
  task: Pick<TaskRecord, "dueDate" | "done">,
  today: string,
) => !task.done && task.dueDate !== null && task.dueDate < today;
/** Today in Dubai time, read when a handler or effect asks (not during render). */
export const todayInDubai = () => dayOf(new Date());

/** Open, done or all, narrowed by the search text (title or notes). */
export function visibleTasks(
  tasks: TaskRecord[],
  state: StateFilter,
  q: string,
): TaskRecord[] {
  const needle = q.trim().toLowerCase();
  return tasks.filter(
    (t) =>
      (state === "all" || (state === "done" ? t.done : !t.done)) &&
      (!needle ||
        t.title.toLowerCase().includes(needle) ||
        t.notes.toLowerCase().includes(needle)),
  );
}
