import type { taskLists, tasks } from "@schema";

export type ListRow = typeof taskLists.$inferSelect;
export type TaskRow = typeof tasks.$inferSelect;
