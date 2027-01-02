import { workspaces } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

export type Workspace = typeof workspaces.$inferSelect;

/** Which workspace a session sees: the active one linked to its Clerk Organization. */
export async function workspaceForOrg(orgId: string | null | undefined): Promise<Workspace | null> {
  if (!orgId) return null;
  const rows = await db
    .select()
    .from(workspaces)
    .where(and(eq(workspaces.clerkOrgId, orgId), eq(workspaces.status, "active")))
    .limit(1);
  return rows[0] ?? null;
}
