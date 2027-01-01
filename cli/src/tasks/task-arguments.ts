import type { Positional } from "../types";

/** The task a command works on. */
export const TASK_ARGUMENT: Positional = {
  name: "task",
  description: "Task id (tk_…)",
  required: true,
};

/** The task list a command works on. */
export const LIST_ARGUMENT: Positional = {
  name: "list",
  description: "List id (tl_…)",
  required: true,
};
