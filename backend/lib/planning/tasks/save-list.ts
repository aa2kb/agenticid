import { taskLists } from "@schema";
import { and, eq, isNull } from "void/db";
import type { SQLWrapper } from "void/db";

import { db } from "@/server/database";

import { ApiProblemError } from "../../api/problem";
import { atomic } from "../../transaction";

/** The list as it will be stored: its name must be free among the owner's personal lists, or among the team's. */
type NamedList = {
  id: string;
  workspaceId: string;
  nameKey: string;
  ownerAgentId: string;
  teamId: string | null;
};

async function isTaken(list: NamedList): Promise<boolean> {
  const sameName = await db
    .select({ id: taskLists.id })
    .from(taskLists)
    .where(
      and(
        eq(taskLists.workspaceId, list.workspaceId),
        eq(taskLists.nameKey, list.nameKey),
        list.teamId
          ? eq(taskLists.teamId, list.teamId)
          : and(isNull(taskLists.teamId), eq(taskLists.ownerAgentId, list.ownerAgentId)),
      ),
    );
  return sameName.some((other) => other.id !== list.id);
}

const nameExists = (): ApiProblemError =>
  new ApiProblemError(409, "list_exists", "A list with this name already exists");

/** Writes a new or renamed list; 409 when another list has its name, also when that one was written at the same moment. */
export async function saveList(list: NamedList, statements: SQLWrapper[]): Promise<void> {
  if (await isTaken(list)) throw nameExists();
  await atomic(statements).catch(async (error: unknown) => {
    if (await isTaken(list)) throw nameExists();
    throw error;
  });
}
