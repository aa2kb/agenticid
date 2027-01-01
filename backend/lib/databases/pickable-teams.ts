import { agentTeamMembers, agentTeams } from "@schema";
import { and, asc, eq, inArray, or } from "void/db";

import { ALL_AGENTS_NAME, allAgentsId } from "@/lib/teams/rules";
import { db } from "@/server/database";

import { ensureAllAgents } from "../teams/ensure-all-agents";
import type { Who } from "./access";

type PickableTeam = {
  id: string;
  name: string;
  kind: "custom" | "all_agents";
  label: string;
};

/** The teams the Owner may share with: All Agents first, then the active teams the Owner belongs to. */
export async function pickableTeams({ agentId, workspaceId }: Who): Promise<PickableTeam[]> {
  await ensureAllAgents(workspaceId);
  const isMember = and(
    eq(agentTeamMembers.workspaceId, workspaceId),
    eq(agentTeamMembers.agentId, agentId),
  );
  const own = db.select({ id: agentTeamMembers.teamId }).from(agentTeamMembers).where(isMember);
  const isPickable = and(
    eq(agentTeams.workspaceId, workspaceId),
    eq(agentTeams.status, "active"),
    or(eq(agentTeams.id, allAgentsId(workspaceId)), inArray(agentTeams.id, own)),
  );
  const teams = await db
    .select({ id: agentTeams.id, name: agentTeams.name, kind: agentTeams.kind })
    .from(agentTeams)
    .where(isPickable)
    .orderBy(asc(agentTeams.name));
  const allAgents = teams.filter(({ kind }) => kind === "all_agents");
  const custom = teams.filter(({ kind }) => kind !== "all_agents");
  const label = `${ALL_AGENTS_NAME} (automatic: every active agent)`;
  return [
    ...allAgents.map((team) => ({ ...team, label })),
    ...custom.map((team) => ({ ...team, label: team.name })),
  ];
}
