import { taskLists } from "@schema";
import { and, asc, eq, inArray, isNull, or } from "void/db";

import { db } from "@/server/database";

import type { ListRow } from "./task-row";
import { teamsOf } from "./teams-of";
import type { TeamPlaces } from "./teams-of";

/** The lists an agent may open, by name: its personal lists and the lists of its teams. */
export async function listsOf(
  workspaceId: string,
  agentId: string,
): Promise<{ lists: ListRow[]; teams: TeamPlaces }> {
  const teams = await teamsOf(workspaceId, agentId);
  const personal = and(isNull(taskLists.teamId), eq(taskLists.ownerAgentId, agentId));
  const shared = teams.size > 0 ? inArray(taskLists.teamId, [...teams.keys()]) : undefined;
  const lists = await db
    .select()
    .from(taskLists)
    .where(and(eq(taskLists.workspaceId, workspaceId), or(personal, shared)))
    .orderBy(asc(taskLists.nameKey));
  return { lists, teams };
}
