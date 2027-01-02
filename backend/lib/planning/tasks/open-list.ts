import { taskLists } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import { notFound } from "../../api/not-found";
import { reachesList } from "./reaches-list";
import type { ListRow } from "./task-row";
import { teamsOf } from "./teams-of";
import type { TeamPlaces } from "./teams-of";

/** A list and the teams of the agent it was opened for. */
export type OpenList = { list: ListRow; teams: TeamPlaces };
type Opening = { agentId: string; listId: string };

/** The list, when the agent may open it; any other list gives the same 404 as a missing one. */
export async function openList(
  workspaceId: string,
  { agentId, listId }: Opening,
): Promise<OpenList> {
  const [list] = await db
    .select()
    .from(taskLists)
    .where(and(eq(taskLists.workspaceId, workspaceId), eq(taskLists.id, listId)))
    .limit(1);
  if (!list) throw notFound();
  const teams = await teamsOf(workspaceId, agentId);
  if (!reachesList(list, { agentId, teams })) throw notFound();
  return { list, teams };
}
