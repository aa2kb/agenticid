import { workspaces } from "@schema";
import { count, eq } from "void/db";

import { WORKSPACE_LIMIT } from "@/lib/workspace/limits";
import { db } from "@/server/database";

/** True when this person has created as many workspaces as one person may. */
export async function reachedWorkspaceLimit(userId: string): Promise<boolean> {
  const [row] = await db
    .select({ created: count() })
    .from(workspaces)
    .where(eq(workspaces.createdByUserId, userId));
  return (row?.created ?? 0) >= WORKSPACE_LIMIT;
}
