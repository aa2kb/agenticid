import { agentTeamMembers, agentTeams } from "@schema";
import { and, eq, inArray } from "void/db";

import { allAgentsId } from "@/lib/teams/rules";
import { db } from "@/server/database";

import type { Caller } from "../teams/caller";
import { ensureAllAgents } from "../teams/ensure-all-agents";
import { membershipsOf } from "../teams/memberships-of";
import type { ApiAgent } from "./to-api-agent";

/** A team as it stands on an agent, with the agent's role in it. */
export type AgentTeamRef = {
  id: string;
  name: string;
  kind: "custom" | "all_agents";
  role: "owner" | "manager" | "member";
  automatic: boolean;
  status: "active" | "archived";
};

type Team = Pick<AgentTeamRef, "id" | "name" | "kind" | "status">;
type Membership = { agentId: string; team: AgentTeamRef };

const teamColumns = {
  id: agentTeams.id,
  name: agentTeams.name,
  kind: agentTeams.kind,
  status: agentTeams.status,
};

const teamRef = (
  { id, name, kind, status }: Team,
  standing: Pick<AgentTeamRef, "role" | "automatic">,
): AgentTeamRef => ({ id, name, kind, ...standing, status });

/** All Agents, which nobody is stored in: every active agent is a member. */
async function allAgentsTeam(workspaceId: string): Promise<AgentTeamRef[]> {
  const rows = await db
    .select(teamColumns)
    .from(agentTeams)
    .where(
      and(eq(agentTeams.workspaceId, workspaceId), eq(agentTeams.id, allAgentsId(workspaceId))),
    )
    .limit(1);
  return rows.map((row) => teamRef(row, { role: "member", automatic: true }));
}

/** The stored memberships of these agents. */
async function storedTeams(workspaceId: string, agentIds: string[]): Promise<Membership[]> {
  if (agentIds.length === 0) return [];
  const rows = await db
    .select({ agentId: agentTeamMembers.agentId, role: agentTeamMembers.role, team: teamColumns })
    .from(agentTeamMembers)
    .innerJoin(
      agentTeams,
      and(
        eq(agentTeams.workspaceId, agentTeamMembers.workspaceId),
        eq(agentTeams.id, agentTeamMembers.teamId),
      ),
    )
    .where(
      and(
        eq(agentTeamMembers.workspaceId, workspaceId),
        inArray(agentTeamMembers.agentId, agentIds),
      ),
    );
  return rows.map(({ agentId, role, team }) => ({
    agentId,
    team: teamRef(team, { role, automatic: false }),
  }));
}

/** The teams of each agent the caller may see: All Agents (active agents), and custom teams the caller is in or administers. */
export async function agentTeamsFor(
  caller: Caller,
  list: Pick<ApiAgent, "id" | "status">[],
): Promise<Map<string, AgentTeamRef[]>> {
  const { workspaceId } = caller;
  await ensureAllAgents(workspaceId);
  const allAgents = await allAgentsTeam(workspaceId);
  const stored = await storedTeams(
    workspaceId,
    list.map((agent) => agent.id),
  );
  const memberships = await membershipsOf(caller);
  const own = new Set(memberships.map((member) => member.teamId));
  const visible = stored.filter(({ team }) => caller.admin || caller.readAll || own.has(team.id));
  return new Map(
    list.map(({ id, status }) => [
      id,
      [
        ...(status === "active" ? allAgents : []),
        ...visible.filter((entry) => entry.agentId === id).map((entry) => entry.team),
      ],
    ]),
  );
}
