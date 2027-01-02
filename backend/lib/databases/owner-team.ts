import { agentTeamMembers, agentTeams } from "@schema";
import { and, eq } from "void/db";

import { allAgentsId } from "@/lib/teams/rules";
import { db } from "@/server/database";

import { ApiProblemError } from "../api/problem";
import { ensureAllAgents } from "../teams/ensure-all-agents";
import type { Who } from "./access";

const refuseTeam = (message: string): ApiProblemError =>
  new ApiProblemError(422, "invalid_team", message);

async function isActiveMember({ agentId, workspaceId }: Who, teamId: string): Promise<boolean> {
  const isMember = and(
    eq(agentTeamMembers.workspaceId, agentTeams.workspaceId),
    eq(agentTeamMembers.teamId, agentTeams.id),
  );
  const isTeam = and(
    eq(agentTeams.workspaceId, workspaceId),
    eq(agentTeams.id, teamId),
    eq(agentTeams.status, "active"),
    eq(agentTeamMembers.agentId, agentId),
  );
  const found = await db
    .select({ id: agentTeams.id })
    .from(agentTeams)
    .innerJoin(agentTeamMembers, isMember)
    .where(isTeam)
    .limit(1);
  return found.length > 0;
}

/** The team that will own a new database: one the agent belongs to. Null, for a personal database, when none is asked for. */
export async function ownerTeam(
  who: Who,
  teamId: string | null | undefined,
): Promise<string | null> {
  if (!teamId) return null;
  await ensureAllAgents(who.workspaceId);
  if (teamId === allAgentsId(who.workspaceId)) {
    throw refuseTeam(
      "Pick a team of this workspace. Share with All Agents instead to open a database to everyone",
    );
  }
  if (await isActiveMember(who, teamId)) return teamId;
  throw refuseTeam("Pick an active team of this workspace that you belong to");
}
