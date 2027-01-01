import { tasks } from "@schema";
import { and, eq, inArray } from "void/db";

import { db } from "@/server/database";

export type TaskCount = { open: number; total: number };

/** How many tasks each list has, and how many are not done. An empty list is simply missing. */
export async function taskCounts(
  workspaceId: string,
  listIds: string[],
): Promise<ReadonlyMap<string, TaskCount>> {
  const counts = new Map<string, TaskCount>();
  if (listIds.length === 0) return counts;
  const found = await db
    .select({ listId: tasks.listId, status: tasks.status })
    .from(tasks)
    .where(and(eq(tasks.workspaceId, workspaceId), inArray(tasks.listId, listIds)));
  for (const { listId, status } of found) {
    const { open, total } = counts.get(listId) ?? { open: 0, total: 0 };
    counts.set(listId, { open: status === "done" ? open : open + 1, total: total + 1 });
  }
  return counts;
}
