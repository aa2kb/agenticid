import { agentTeamMembers } from "@schema";
import { and, eq, sql } from "void/db";
import type { SQLWrapper } from "void/db";

import { db } from "@/server/database";

/** Makes a member the Owner, but only while the team has none: two owners are never possible. */
export const makeOwner = (teamId: string, agentId: string): PromiseLike<unknown> & SQLWrapper =>
  db
    .update(agentTeamMembers)
    .set({ role: "owner" })
    .where(
      and(
        eq(agentTeamMembers.teamId, teamId),
        eq(agentTeamMembers.agentId, agentId),
        sql`NOT EXISTS (SELECT 1 FROM agent_team_members o WHERE o.team_id = ${teamId} AND o.role = 'owner')`,
      ),
    );
