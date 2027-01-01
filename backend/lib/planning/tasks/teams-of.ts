import { agents, agentTeamMembers, agentTeams } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import { ensureAllAgents } from "../../teams/ensure-all-agents";

/** A team an agent shares lists with. All Agents has no roles. */
export type TeamPlace = {
  id: string;
  name: string;
  kind: "custom" | "all_agents";
  role: "owner" | "manager" | "member" | null;
};
export type TeamPlaces = ReadonlyMap<string, TeamPlace>;

const teamsWithRole = async (workspaceId: string, agentId: string): Promise<TeamPlace[]> =>
  db
    .select({
      id: agentTeams.id,
      name: agentTeams.name,
      kind: agentTeams.kind,
      role: agentTeamMembers.role,
    })
    .from(agentTeams)
    .leftJoin(
      agentTeamMembers,
      and(eq(agentTeamMembers.teamId, agentTeams.id), eq(agentTeamMembers.agentId, agentId)),
    )
    .where(and(eq(agentTeams.workspaceId, workspaceId), eq(agentTeams.status, "active")));

async function isActive(workspaceId: string, agentId: string): Promise<boolean> {
  const [found] = await db
    .select({ status: agents.status })
    .from(agents)
    .where(and(eq(agents.workspaceId, workspaceId), eq(agents.id, agentId)))
    .limit(1);
  return found?.status === "active";
}

/** The teams an agent may share lists with right now: active teams it belongs to, and All Agents (while the agent is active). */
export async function teamsOf(workspaceId: string, agentId: string): Promise<TeamPlaces> {
  await ensureAllAgents(workspaceId);
  const [teams, active] = await Promise.all([
    teamsWithRole(workspaceId, agentId),
    isActive(workspaceId, agentId),
  ]);
  const places = teams.flatMap((team): TeamPlace[] => {
    if (team.kind === "all_agents") return active ? [{ ...team, role: null }] : [];
    return team.role === null ? [] : [team];
  });
  return new Map(places.map((place) => [place.id, place]));
}
