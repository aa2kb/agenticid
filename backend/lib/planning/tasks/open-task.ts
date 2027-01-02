import { tasks } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import { notFound } from "../../api/not-found";
import { openList } from "./open-list";
import type { OpenList } from "./open-list";
import type { TaskRow } from "./task-row";

type Opening = { agentId: string; taskId: string };

/** A task with its list, when the agent may open that list; otherwise the same 404 as for a missing task. */
export async function openTask(
  workspaceId: string,
  { agentId, taskId }: Opening,
): Promise<OpenList & { task: TaskRow }> {
  const [task] = await db
    .select()
    .from(tasks)
    .where(and(eq(tasks.workspaceId, workspaceId), eq(tasks.id, taskId)))
    .limit(1);
  if (!task) throw notFound();
  return { task, ...(await openList(workspaceId, { agentId, listId: task.listId })) };
}
