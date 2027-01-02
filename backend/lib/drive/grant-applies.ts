import { driveGrants } from "@schema";
import { and, eq, inArray, or } from "void/db";
import type { SQL } from "void/db";

import { allAgentsId } from "@/lib/teams/rules";
import { activeTeamIds } from "@/server/teams/active-team-ids";

import type { Who } from "./access";

/**
 * The condition "a grant that applies to this agent": its own, one of an active team it is in, or the workspace's
 * All Agents team (every acting agent is an active agent, so it is in it).
 */
export function grantApplies(who: Who): SQL | undefined {
  const { subjectId, subjectType } = driveGrants;
  const ownTeam = inArray(subjectId, activeTeamIds(who.workspaceId, who.agentId));
  const allAgents = eq(subjectId, allAgentsId(who.workspaceId));
  return or(
    and(eq(subjectType, "agent"), eq(subjectId, who.agentId)),
    and(eq(subjectType, "team"), or(ownTeam, allAgents)),
  );
}
