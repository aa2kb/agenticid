import { taskLists } from "@schema";

import { db } from "@/server/database";

import { ApiProblemError } from "../../api/problem";
import { newId } from "../../ids";
import type { Caller } from "../../teams/caller";
import { resolveSubject } from "../access";
import { recordPlanning } from "../record";
import { cleanListName } from "./clean-list-name";
import type { TaskList } from "./describe-lists";
import { getList } from "./get-list";
import { saveList } from "./save-list";
import { teamsOf } from "./teams-of";

type NewList = { name: string; team?: string | null | undefined };

/** `team` empty makes a personal list; a team id shares it with that team (the agent must belong to it). */
export async function createList(
  caller: Caller,
  input: NewList,
  agent?: string,
): Promise<TaskList> {
  const subject = await resolveSubject(caller, agent, "write");
  const named = cleanListName(input.name);
  const teams = await teamsOf(caller.workspaceId, subject.id);
  const team = input.team ? teams.get(input.team) : undefined;
  if (input.team && !team) {
    throw new ApiProblemError(
      403,
      "forbidden",
      "Share a list only with an active team the agent belongs to",
    );
  }
  const at = new Date();
  const list = {
    ...named,
    id: newId("tl"),
    workspaceId: caller.workspaceId,
    ownerAgentId: subject.id,
    teamId: team?.id ?? null,
    createdAt: at,
    updatedAt: at,
  };
  const change = { target: "task_list", action: "list_created", at } as const;
  await saveList(list, [
    db.insert(taskLists).values(list),
    ...recordPlanning(caller, { ...change, subjectAgentId: subject.id, recordId: list.id }),
  ]);
  return getList(caller, { id: list.id, agent: subject.id });
}
