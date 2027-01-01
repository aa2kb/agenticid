import { workspaces } from "@schema";
import { and, eq, isNull } from "void/db";

import { db } from "@/server/database";

async function findTeamUuid(workspaceId: string): Promise<string | null> {
  const [found] = await db
    .select({ id: workspaces.teamUuid })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .limit(1);
  return found?.id ?? null;
}

/** The workspace's immutable team UUID; a workspace without one gets it here, once. */
export async function ensureTeamUuid(workspaceId: string): Promise<string> {
  const existing = await findTeamUuid(workspaceId);
  if (existing) return existing;
  await db
    .update(workspaces)
    .set({ teamUuid: crypto.randomUUID() })
    .where(and(eq(workspaces.id, workspaceId), isNull(workspaces.teamUuid)));
  const filled = await findTeamUuid(workspaceId);
  if (!filled) throw new Error(`Workspace ${workspaceId} has no team UUID`);
  return filled;
}
