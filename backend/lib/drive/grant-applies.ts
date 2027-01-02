import { agentTeamMembers, agentTeams, driveGrants } from "@schema";
import { and, eq, inArray, or } from "void/db";
import type { SQL, SQLWrapper } from "void/db";

import { allAgentsId } from "@/lib/teams/rules";
import { db } from "@/server/database";

import type { Who } from "./access";

/** Active custom teams this agent belongs to; an archived team confers nothing. */
function teamsOf({ agentId, workspaceId }: Who): SQLWrapper {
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
        eq(agentTeamMembers.workspaceId, workspaceId),
        eq(agentTeamMembers.agentId, agentId),
        eq(agentTeams.status, "active"),
      ),
    );
}

/**
 * The condition "a grant that applies to this agent": its own, one of an active team it is in, or the workspace's
 * All Agents team (every acting agent is an active agent, so it is in it).
 */
export function grantApplies(who: Who): SQL | undefined {
  const { subjectId, subjectType } = driveGrants;
  const ownTeam = inArray(subjectId, teamsOf(who));
  const allAgents = eq(subjectId, allAgentsId(who.workspaceId));
  return or(
    and(eq(subjectType, "agent"), eq(subjectId, who.agentId)),
    and(eq(subjectType, "team"), or(ownTeam, allAgents)),
  );
}
