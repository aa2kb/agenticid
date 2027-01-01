/** Which workspace a session sees: the active one linked to its Clerk Organization. */
import { workspaces } from "@schema";
import { and, count, eq, inArray } from "void/db";

import { WORKSPACE_LIMIT } from "@/lib/workspace/rules";
import { db } from "@/server/database";

export type Workspace = typeof workspaces.$inferSelect;

export async function workspaceForOrg(orgId: string | null | undefined): Promise<Workspace | null> {
  if (!orgId) return null;
  const rows = await db
    .select()
    .from(workspaces)
    .where(and(eq(workspaces.clerkOrgId, orgId), eq(workspaces.status, "active")))
    .limit(1);
  return rows[0] ?? null;
}

/** The active workspaces linked to any of these organizations. */
export async function workspacesForOrgs(orgIds: string[]): Promise<Workspace[]> {
  if (orgIds.length === 0) return [];
  return db
    .select()
    .from(workspaces)
    .where(and(inArray(workspaces.clerkOrgId, orgIds), eq(workspaces.status, "active")));
}

/** True when this person has created as many workspaces as one person may. */
export async function reachedWorkspaceLimit(userId: string): Promise<boolean> {
  const [row] = await db
    .select({ created: count() })
    .from(workspaces)
    .where(eq(workspaces.createdByUserId, userId));
  return (row?.created ?? 0) >= WORKSPACE_LIMIT;
}

export async function workspaceWithSlug(slug: string): Promise<Workspace | null> {
  return (await db.select().from(workspaces).where(eq(workspaces.slug, slug)).limit(1))[0] ?? null;
}
