import type { Flag } from "../types";

/** What can be said about a task. */
export const TASK_FLAGS: Flag[] = [
  { name: "title", type: "string", description: "Task title" },
  { name: "notes", type: "string", description: "Notes" },
  {
    name: "assignee",
    type: "string",
    description:
      "Agent id or slug; `none` for Unassigned. Shared list: an active member of its team. Personal list: its owner",
  },
  { name: "due", type: "string", description: "Due day, YYYY-MM-DD; `none` to clear" },
  { name: "status", type: "string", description: "todo, in_progress or done" },
  { name: "priority", type: "string", description: "low, normal, high or urgent" },
];
