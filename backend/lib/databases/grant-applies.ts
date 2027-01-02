import { databaseGrants } from "@schema";
import type { SQL } from "drizzle-orm";
import { and, eq, inArray, or } from "void/db";

import { allAgentsId } from "@/lib/teams/rules";
import { activeTeamIds } from "@/server/teams/active-team-ids";

import type { Who } from "./access";

/**
 * The condition "a grant that applies to this caller": the agent's own, one of an active team it is in, All Agents,
 * the whole workspace (agents and people), or, for a signed-in console person, a grant to that person.
 */
export function grantApplies(who: Who): SQL | undefined {
  const { subjectId, subjectType } = databaseGrants;
  const ownTeam = inArray(subjectId, activeTeamIds(who.workspaceId, who.agentId));
  const allAgents = eq(subjectId, allAgentsId(who.workspaceId));
  return or(
    and(eq(subjectType, "agent"), eq(subjectId, who.agentId)),
    and(eq(subjectType, "team"), or(ownTeam, allAgents)),
    and(eq(subjectType, "workspace"), eq(subjectId, who.workspaceId)),
    who.userId ? and(eq(subjectType, "user"), eq(subjectId, who.userId)) : undefined,
  );
}
