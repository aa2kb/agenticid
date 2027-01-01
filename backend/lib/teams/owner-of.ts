import { agentTeamMembers } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

/** The id of the agent that owns a custom team, or null while it has no owner. */
export async function ownerOf(workspaceId: string, teamId: string): Promise<string | null> {
  const [owner] = await db
    .select({ agentId: agentTeamMembers.agentId })
    .from(agentTeamMembers)
    .where(
      and(
        eq(agentTeamMembers.workspaceId, workspaceId),
        eq(agentTeamMembers.teamId, teamId),
        eq(agentTeamMembers.role, "owner"),
      ),
    )
    .limit(1);
  return owner?.agentId ?? null;
}
