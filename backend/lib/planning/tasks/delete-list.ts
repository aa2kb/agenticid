import { taskLists, tasks } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import type { Caller } from "../../teams/caller";
import { atomic } from "../../transaction";
import { resolveSubject } from "../access";
import { recordPlanning } from "../record";
import type { Target } from "../target";
import { openList } from "./open-list";
import { requireLead } from "./require-lead";
import { taskCounts } from "./task-counts";

/** Deleting a list deletes the tasks in it. The same people as for renaming it. */
export async function deleteList(
  caller: Caller,
  { id, agent }: Target,
): Promise<{ id: string; tasksRemoved: number }> {
  const subject = await resolveSubject(caller, agent, "write");
  const { workspaceId } = caller;
  requireLead(await openList(workspaceId, { agentId: subject.id, listId: id }), subject.id);
  const counts = await taskCounts(workspaceId, [id]);
  const at = new Date();
  const change = { target: "task_list", action: "list_deleted", at } as const;
  await atomic([
    db.delete(tasks).where(and(eq(tasks.workspaceId, workspaceId), eq(tasks.listId, id))),
    db.delete(taskLists).where(and(eq(taskLists.workspaceId, workspaceId), eq(taskLists.id, id))),
    ...recordPlanning(caller, { ...change, subjectAgentId: subject.id, recordId: id }),
  ]);
  return { id, tasksRemoved: counts.get(id)?.total ?? 0 };
}
