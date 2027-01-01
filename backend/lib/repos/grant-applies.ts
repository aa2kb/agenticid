import { agentTeamMembers, agentTeams, repoGrants } from "@schema";
import { and, eq, inArray, or } from "void/db";
import type { SQL, SQLWrapper } from "void/db";

import { allAgentsId } from "@/lib/teams/rules";
import { db } from "@/server/database";

import type { Who } from "./model";

/** Active custom teams this agent belongs to; an archived team confers nothing. */
const teamsOf = (who: Who): SQLWrapper =>
  db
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
        eq(agentTeamMembers.agentId, who.id),
        eq(agentTeams.status, "active"),
      ),
    );

const teamApplies = (who: Who): SQL | undefined =>
  and(
    eq(repoGrants.subjectType, "team"),
    or(
      inArray(repoGrants.subjectId, teamsOf(who)),
      eq(repoGrants.subjectId, allAgentsId(who.workspaceId)),
    ),
  );

/** The grants that apply to this caller. Team grants reach agents only: people are not members of agent teams. */
export const grantApplies = (who: Who): SQL | undefined =>
  who.type === "user"
    ? and(eq(repoGrants.subjectType, "user"), eq(repoGrants.subjectId, who.id))
    : or(
        and(eq(repoGrants.subjectType, "agent"), eq(repoGrants.subjectId, who.id)),
        teamApplies(who),
      );
