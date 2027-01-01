import { PRIORITY_RANK } from "./priority-rank";
import type { TaskRow } from "./task-row";

/** Sorts after every real due date. */
const NO_DUE_DATE = "9999";

/** Open tasks first, by due date, then priority, then age. */
export const byUrgency = (left: TaskRow, right: TaskRow): number =>
  Number(left.status === "done") - Number(right.status === "done") ||
  (left.dueDate ?? NO_DUE_DATE).localeCompare(right.dueDate ?? NO_DUE_DATE) ||
  PRIORITY_RANK[right.priority] - PRIORITY_RANK[left.priority] ||
  left.createdAt.getTime() - right.createdAt.getTime() ||
  left.id.localeCompare(right.id);
