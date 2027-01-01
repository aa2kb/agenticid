import { agents, agentTeamMembers } from "@schema";
import { and, count, eq, inArray } from "void/db";

import type { TeamRole } from "@/lib/teams/rules";
import { db } from "@/server/database";

import { agentsById } from "./agents-by-id";
import type { AgentLite } from "./agents-by-id";
import type { Caller } from "./caller";
import { membershipsOf } from "./memberships-of";
import type { TeamRow } from "./team-row";

type Stored = { teamId: string; agentId: string; role: TeamRole; status: AgentLite["status"] };

/** Who is in the teams of a list: how many active agents each has, who owns it and what the caller is in it. */
export type TeamPeople = {
  memberCount: (team: TeamRow) => number;
  ownerOf: (team: TeamRow) => AgentLite | undefined;
  roleIn: (team: TeamRow) => TeamRole | null;
};

async function storedMembers(workspaceId: string, teamIds: string[]): Promise<Stored[]> {
  if (teamIds.length === 0) return [];
  return db
    .select({
      teamId: agentTeamMembers.teamId,
      agentId: agentTeamMembers.agentId,
      role: agentTeamMembers.role,
      status: agents.status,
    })
    .from(agentTeamMembers)
    .innerJoin(
      agents,
      and(
        eq(agents.workspaceId, agentTeamMembers.workspaceId),
        eq(agents.id, agentTeamMembers.agentId),
      ),
    )
    .where(
      and(eq(agentTeamMembers.workspaceId, workspaceId), inArray(agentTeamMembers.teamId, teamIds)),
    );
}

async function countActiveAgents(workspaceId: string): Promise<number> {
  const [active] = await db
    .select({ total: count() })
    .from(agents)
    .where(and(eq(agents.workspaceId, workspaceId), eq(agents.status, "active")));
  return active?.total ?? 0;
}

/** Everything a list of teams shows about people, read once for the whole list. */
export async function teamPeople(caller: Caller, teams: TeamRow[]): Promise<TeamPeople> {
  const customIds = teams.filter((team) => team.kind === "custom").map((team) => team.id);
  const [members, activeAgents, mine] = await Promise.all([
    storedMembers(caller.workspaceId, customIds),
    countActiveAgents(caller.workspaceId),
    membershipsOf(caller),
  ]);
  const owners = new Map(
    members.filter(({ role }) => role === "owner").map(({ teamId, agentId }) => [teamId, agentId]),
  );
  const people = await agentsById(caller.workspaceId, [...owners.values()]);
  const myRole = new Map(mine.map(({ teamId, role }) => [teamId, role]));
  const activeIn = (teamId: string): number =>
    members.filter((member) => member.teamId === teamId && member.status === "active").length;
  return {
    memberCount: (team) => (team.kind === "all_agents" ? activeAgents : activeIn(team.id)),
    ownerOf: (team) => people.get(owners.get(team.id) ?? ""),
    roleIn(team) {
      if (team.kind !== "all_agents") return myRole.get(team.id) ?? null;
      return caller.agentId ? "member" : null;
    },
  };
}
