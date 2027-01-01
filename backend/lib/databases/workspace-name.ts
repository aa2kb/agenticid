import { workspaces } from "@schema";
import { eq } from "void/db";

import { db } from "@/server/database";

/** The name of a workspace; empty when it no longer exists. */
export async function workspaceName(workspaceId: string): Promise<string> {
  const [workspace] = await db
    .select({ name: workspaces.name })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .limit(1);
  return workspace?.name ?? "";
}
