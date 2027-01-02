import { agentTeams } from "@schema";
import { and, eq, inArray } from "void/db";

import { db } from "@/server/database";

import { ApiProblemError } from "../api/problem";

type Joinable = Pick<typeof agentTeams.$inferSelect, "id" | "kind" | "status">;

/** The team, unless an agent cannot join it. */
function joinable(id: string, team: Joinable | undefined): Joinable {
  if (!team) {
    throw new ApiProblemError(
      422,
      "invalid_team",
      `teamIds: ${id} is not a team of this workspace`,
    );
  }
  if (team.status === "archived") {
    throw new ApiProblemError(422, "team_archived", `teamIds: ${id} is archived; restore it first`);
  }
  return team;
}

/** The teams a new agent joins: active custom teams of this workspace (All Agents needs no entry). */
export async function joinableTeams(workspaceId: string, teamIds: string[]): Promise<string[]> {
  const wanted = [...new Set(teamIds)];
  if (wanted.length === 0) return [];
  const rows = await db
    .select({ id: agentTeams.id, kind: agentTeams.kind, status: agentTeams.status })
    .from(agentTeams)
    .where(and(eq(agentTeams.workspaceId, workspaceId), inArray(agentTeams.id, wanted)));
  const byId = new Map(rows.map((row) => [row.id, row]));
  return wanted
    .map((id) => joinable(id, byId.get(id)))
    .filter((team) => team.kind === "custom")
    .map((team) => team.id);
}
