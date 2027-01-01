import { tasks } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import type { Caller } from "../../teams/caller";
import { atomic } from "../../transaction";
import { resolveSubject } from "../access";
import { recordPlanning } from "../record";
import type { Target } from "../target";
import { cleanTask } from "./clean-task";
import type { TaskFields } from "./create-task";
import type { Task } from "./describe-tasks";
import { eligibleAssignee } from "./eligible-assignee";
import { getTask } from "./get-task";
import { openTask } from "./open-task";
import type { ListRow, TaskRow } from "./task-row";

type StatusChange = { action: string; completedAt: Date | null };

function statusChange(task: TaskRow, status: TaskRow["status"], at: Date): StatusChange {
  const wasDone = task.status === "done";
  if (status === "done") {
    return wasDone
      ? { action: "updated", completedAt: task.completedAt }
      : { action: "completed", completedAt: at };
  }
  return { action: wasDone ? "reopened" : "updated", completedAt: null };
}

/** The task's fields after the change; the assignee is checked first. */
async function changedFields(
  task: TaskRow,
  list: ListRow,
  { assignee, title, notes, dueDate, priority }: TaskFields,
): Promise<Pick<TaskRow, "title" | "notes" | "assigneeAgentId" | "dueDate" | "priority">> {
  const assigneeAgentId =
    assignee === undefined ? task.assigneeAgentId : await eligibleAssignee(list, assignee);
  return {
    title: title === undefined ? task.title : cleanTask.title(title),
    notes: notes === undefined ? task.notes : cleanTask.notes(notes),
    assigneeAgentId,
    dueDate: dueDate === undefined ? task.dueDate : cleanTask.dueDate(dueDate),
    priority: priority ?? task.priority,
  };
}

/** Changes what was sent; status `done` completes the task and any other status reopens it. */
export async function updateTask(
  caller: Caller,
  { id, agent }: Target,
  patch: TaskFields,
): Promise<Task> {
  const subject = await resolveSubject(caller, agent, "write");
  const { workspaceId } = caller;
  const { task, list } = await openTask(workspaceId, { agentId: subject.id, taskId: id });
  const at = new Date();
  const status = patch.status ?? task.status;
  const { action, completedAt } = statusChange(task, status, at);
  const fields = await changedFields(task, list, patch);
  const change = { target: "task", action, at } as const;
  await atomic([
    db
      .update(tasks)
      .set({ ...fields, status, completedAt, updatedAt: at })
      .where(and(eq(tasks.workspaceId, workspaceId), eq(tasks.id, id))),
    ...recordPlanning(caller, { ...change, subjectAgentId: subject.id, recordId: id }),
  ]);
  return getTask(caller, { id, agent: subject.id });
}
