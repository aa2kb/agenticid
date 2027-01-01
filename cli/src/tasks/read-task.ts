import { readText } from "../flags/read-text";
import { readClearable } from "../planning/read-clearable";
import type { Context } from "../types";

type GivenTask = {
  title: string | undefined;
  notes: string | undefined;
  assignee: string | null | undefined;
  dueDate: string | null | undefined;
  status: string | undefined;
  priority: string | undefined;
};

/** Reads what was said about a task. */
export function readTask(context: Context): GivenTask {
  return {
    title: readText(context, "title"),
    notes: readText(context, "notes"),
    assignee: readClearable(context, "assignee"),
    dueDate: readClearable(context, "due"),
    status: readText(context, "status"),
    priority: readText(context, "priority"),
  };
}
