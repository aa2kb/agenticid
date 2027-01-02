import { agentTeamMembers, agentTeams } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

/** Active teams this agent owns: deactivating it would leave them without an owner. */
export async function ownedTeamNames(workspaceId: string, agentId: string): Promise<string[]> {
  const rows = await db
    .select({ name: agentTeams.name })
    .from(agentTeamMembers)
    .innerJoin(agentTeams, eq(agentTeams.id, agentTeamMembers.teamId))
    .where(
      and(
        eq(agentTeamMembers.workspaceId, workspaceId),
        eq(agentTeamMembers.agentId, agentId),
        eq(agentTeamMembers.role, "owner"),
        eq(agentTeams.status, "active"),
      ),
    );
  return rows.map((row) => row.name);
}
