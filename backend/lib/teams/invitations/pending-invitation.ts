import { agentTeamInvitations } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import type { InvitationRow } from "./invitation-info";

/** The one invitation of an agent to a team that is still open, expired or not. */
export async function pendingInvitation(
  teamId: string,
  agentId: string,
): Promise<InvitationRow | undefined> {
  const [pending] = await db
    .select()
    .from(agentTeamInvitations)
    .where(
      and(
        eq(agentTeamInvitations.teamId, teamId),
        eq(agentTeamInvitations.agentId, agentId),
        eq(agentTeamInvitations.status, "pending"),
      ),
    )
    .limit(1);
  return pending;
}
