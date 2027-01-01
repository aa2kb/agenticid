import { z } from "@hono/zod-openapi";

import { TASK_NOTES_MAX, TASK_TITLE_MAX } from "../tasks/rules";
import { priority, status } from "./task-schemas";
import { day } from "./time-schemas";

const taskFields = {
  title: z.string().max(TASK_TITLE_MAX + 100),
  notes: z
    .string()
    .max(TASK_NOTES_MAX + 100)
    .optional(),
  assignee: z.string().max(100).nullable().optional().openapi({
    description:
      "An agent id or slug; null or leave out for Unassigned. A shared list: an active member of its team. A personal list: its owner",
  }),
  dueDate: day.nullable().optional().openapi({ description: "YYYY-MM-DD, or null for none" }),
  status: status.optional(),
  priority: priority.optional(),
};
export const taskInput = z
  .strictObject({
    list: z.string().max(100).openapi({ description: "The list (tl_…) to add the task to" }),
    ...taskFields,
  })
  .openapi("TaskInput");
export const taskPatch = z
  .strictObject({ ...taskFields, title: taskFields.title.optional() })
  .refine((change) => Object.keys(change).length > 0, {
    error: "Send at least one field to change",
  })
  .openapi("TaskChange", {
    description: "Set status to done to complete a task, or back to todo to reopen it",
  });
