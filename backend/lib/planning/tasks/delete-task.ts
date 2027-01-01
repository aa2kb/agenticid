import { tasks } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import type { Caller } from "../../teams/caller";
import { atomic } from "../../transaction";
import { resolveSubject } from "../access";
import { recordPlanning } from "../record";
import type { Target } from "../target";
import { openTask } from "./open-task";

/** Deletes a task of a list the agent may open. */
export async function deleteTask(caller: Caller, { id, agent }: Target): Promise<{ id: string }> {
  const subject = await resolveSubject(caller, agent, "write");
  const { workspaceId } = caller;
  await openTask(workspaceId, { agentId: subject.id, taskId: id });
  const change = { target: "task", action: "deleted", at: new Date() } as const;
  await atomic([
    db.delete(tasks).where(and(eq(tasks.workspaceId, workspaceId), eq(tasks.id, id))),
    ...recordPlanning(caller, { ...change, subjectAgentId: subject.id, recordId: id }),
  ]);
  return { id };
}
