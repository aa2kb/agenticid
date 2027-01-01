import { agentTeams } from "@schema";
import { and, asc, eq } from "void/db";

import { ALL_AGENTS_NAME, allAgentsId } from "@/lib/teams/rules";
import { db } from "@/server/database";

import { ensureAllAgents } from "../teams/ensure-all-agents";
import { memberTeamIds } from "./member-team-ids";
import type { Who } from "./model";

export type PickableTeam = Pick<typeof agentTeams.$inferSelect, "id" | "name" | "kind">;

/** The teams the owner may share with: All Agents first; an agent picks among its own active teams, a person among all. */
export async function pickableTeams(who: Who): Promise<PickableTeam[]> {
  await ensureAllAgents(who.workspaceId);
  const rows = await db
    .select({ id: agentTeams.id, name: agentTeams.name, kind: agentTeams.kind })
    .from(agentTeams)
    .where(and(eq(agentTeams.workspaceId, who.workspaceId), eq(agentTeams.status, "active")))
    .orderBy(asc(agentTeams.name));
  const mine = who.type === "agent" ? await memberTeamIds(who) : null;
  const everyone = allAgentsId(who.workspaceId);
  const teams = rows
    .filter((team) => team.id === everyone || !mine || mine.has(team.id))
    .map((team) => (team.kind === "all_agents" ? { ...team, name: ALL_AGENTS_NAME } : team));
  return [
    ...teams.filter((team) => team.kind === "all_agents"),
    ...teams.filter((team) => team.kind !== "all_agents"),
  ];
}
