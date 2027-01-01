import { tasks } from "@schema";

import { db } from "@/server/database";

import { newId } from "../../ids";
import type { Caller } from "../../teams/caller";
import { atomic } from "../../transaction";
import { resolveSubject } from "../access";
import { recordPlanning } from "../record";
import { cleanTask } from "./clean-task";
import type { Task } from "./describe-tasks";
import { eligibleAssignee } from "./eligible-assignee";
import { getTask } from "./get-task";
import { openList } from "./open-list";
import type { TaskRow } from "./task-row";

/** What may be sent for a task; what is left out takes its default, or stays as it is. */
export type TaskFields = {
  title?: string | undefined;
  notes?: string | undefined;
  assignee?: string | null | undefined;
  dueDate?: string | null | undefined;
  status?: TaskRow["status"] | undefined;
  priority?: TaskRow["priority"] | undefined;
};
type NewTask = TaskFields & { list: string; title: string };

/** Adds a task to a list the agent may open. */
export async function createTask(caller: Caller, input: NewTask, agent?: string): Promise<Task> {
  const subject = await resolveSubject(caller, agent, "write");
  const { workspaceId } = caller;
  const { list } = await openList(workspaceId, { agentId: subject.id, listId: input.list });
  const title = cleanTask.title(input.title);
  const assigneeAgentId = await eligibleAssignee(list, input.assignee ?? null);
  const notes = cleanTask.notes(input.notes ?? "");
  const dueDate = cleanTask.dueDate(input.dueDate ?? null);
  const id = newId("tk");
  const at = new Date();
  const { status = "todo", priority = "normal" } = input;
  const change = { target: "task", action: "created", at } as const;
  await atomic([
    db.insert(tasks).values({
      id,
      workspaceId,
      listId: list.id,
      title,
      notes,
      assigneeAgentId,
      dueDate,
      status,
      priority,
      createdByAgentId: subject.id,
      createdAt: at,
      updatedAt: at,
      completedAt: status === "done" ? at : null,
    }),
    ...recordPlanning(caller, { ...change, subjectAgentId: subject.id, recordId: id }),
  ]);
  return getTask(caller, { id, agent: subject.id });
}
