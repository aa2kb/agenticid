import { agentTeams } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

/** Whether a team of the workspace has this name key. Asked only after a write failed: the database decides who was first. */
export async function isNameTaken(workspaceId: string, nameKey: string): Promise<boolean> {
  const found = await db
    .select({ id: agentTeams.id })
    .from(agentTeams)
    .where(and(eq(agentTeams.workspaceId, workspaceId), eq(agentTeams.nameKey, nameKey)))
    .limit(1);
  return found.length > 0;
}
