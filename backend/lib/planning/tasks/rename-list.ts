import { taskLists } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import type { Caller } from "../../teams/caller";
import { resolveSubject } from "../access";
import { recordPlanning } from "../record";
import type { Target } from "../target";
import { cleanListName } from "./clean-list-name";
import type { TaskList } from "./describe-lists";
import { getList } from "./get-list";
import { openList } from "./open-list";
import { requireLead } from "./require-lead";
import { saveList } from "./save-list";

/** Renames a list: its owner; for a shared list its creator and the team's owner and managers. */
export async function renameList(
  caller: Caller,
  { id, agent }: Target,
  input: { name: string },
): Promise<TaskList> {
  const subject = await resolveSubject(caller, agent, "write");
  const { workspaceId } = caller;
  const opened = await openList(workspaceId, { agentId: subject.id, listId: id });
  requireLead(opened, subject.id);
  const named = cleanListName(input.name);
  const at = new Date();
  const change = { target: "task_list", action: "list_renamed", at } as const;
  // A personal list is its owner's; only the owner gets this far with one.
  await saveList({ ...opened.list, ...named }, [
    db
      .update(taskLists)
      .set({ ...named, updatedAt: at })
      .where(and(eq(taskLists.workspaceId, workspaceId), eq(taskLists.id, id))),
    ...recordPlanning(caller, { ...change, subjectAgentId: subject.id, recordId: id }),
  ]);
  return getList(caller, { id, agent: subject.id });
}
