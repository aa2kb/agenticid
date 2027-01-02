import { agentTeamMembers, agentTeams } from "@schema";
import { and, eq } from "void/db";
import type { SQLWrapper } from "void/db";

import { db } from "@/server/database";

/** A query for the active custom teams an agent belongs to; an archived team confers nothing. */
export const activeTeamIds = (workspaceId: string, agentId: string): SQLWrapper =>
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
        eq(agentTeamMembers.workspaceId, workspaceId),
        eq(agentTeamMembers.agentId, agentId),
        eq(agentTeams.status, "active"),
      ),
    );
