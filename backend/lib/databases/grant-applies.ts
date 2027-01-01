import { agentTeamMembers, agentTeams, databaseGrants } from "@schema";
import type { SQL, SQLWrapper } from "drizzle-orm";
import { and, eq, inArray, or } from "void/db";

import { allAgentsId } from "@/lib/teams/rules";
import { db } from "@/server/database";

import type { Who } from "./access";

/** Active custom teams this agent belongs to; an archived team confers nothing. */
function teamsOf(who: Who): SQLWrapper {
  return db
    .select({ id: agentTeamMembers.teamId })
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
        eq(agentTeamMembers.workspaceId, who.workspaceId),
        eq(agentTeamMembers.agentId, who.agentId),
        eq(agentTeams.status, "active"),
      ),
    );
}

/**
 * The condition "a grant that applies to this caller": the agent's own, one of an active team it is in, All Agents,
 * the whole workspace (agents and people), or, for a signed-in console person, a grant to that person.
 */
export function grantApplies(who: Who): SQL | undefined {
  const { subjectId, subjectType } = databaseGrants;
  const ownTeam = inArray(subjectId, teamsOf(who));
  const allAgents = eq(subjectId, allAgentsId(who.workspaceId));
  return or(
    and(eq(subjectType, "agent"), eq(subjectId, who.agentId)),
    and(eq(subjectType, "team"), or(ownTeam, allAgents)),
    and(eq(subjectType, "workspace"), eq(subjectId, who.workspaceId)),
    who.userId ? and(eq(subjectType, "user"), eq(subjectId, who.userId)) : undefined,
  );
}
