import type { tasks } from "@schema";

/** What a task may hold. The API's schemas, the services and the ordering use these. */
export const STATUSES = ["todo", "in_progress", "done"] as const;
export const PRIORITIES = ["low", "normal", "high", "urgent"] as const;
export type Priority = (typeof tasks.$inferSelect)["priority"];

export const LIST_NAME_MAX = 80;
export const TASK_TITLE_MAX = 200;
export const TASK_NOTES_MAX = 4000;
