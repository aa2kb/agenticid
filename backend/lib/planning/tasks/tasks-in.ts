import { tasks } from "@schema";
import { and, eq, inArray } from "void/db";

import { db } from "@/server/database";

import type { ListRow, TaskRow } from "./task-row";

/** The tasks of the lists; with an assignee only the ones assigned to that agent. */
export async function tasksIn(
  workspaceId: string,
  lists: ListRow[],
  assigneeId?: string,
): Promise<TaskRow[]> {
  if (lists.length === 0) return [];
  const listIds = lists.map((list) => list.id);
  return db
    .select()
    .from(tasks)
    .where(
      and(
        eq(tasks.workspaceId, workspaceId),
        inArray(tasks.listId, listIds),
        assigneeId === undefined ? undefined : eq(tasks.assigneeAgentId, assigneeId),
      ),
    );
}
