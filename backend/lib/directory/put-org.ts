import { clerkOrganizations, workspaces } from "@schema";
import { eq } from "void/db";

import { closeMemberships } from "./close-memberships";
import type { DirectoryTx } from "./directory-write";
import { isStale } from "./is-stale";
import { revokeRepoTokens } from "./revoke-repo-tokens";

/** One organization as Clerk has it. */
export type Org = typeof clerkOrganizations.$inferSelect;

/** Its workspace takes the new name, or is suspended and its people's repo tokens end. */
async function updateWorkspace(tx: DirectoryTx, next: Org): Promise<void> {
  const [workspace] = await tx
    .update(workspaces)
    .set(next.deletedAt ? { status: "suspended" } : { name: next.name })
    .where(eq(workspaces.clerkOrgId, next.id))
    .returning({ id: workspaces.id });
  if (workspace && next.deletedAt) {
    await revokeRepoTokens(tx, next.deletedAt, { workspaceId: workspace.id });
  }
}

/** Save an organization's latest revision and close its memberships when Clerk deleted it. */
export async function putOrg(tx: DirectoryTx, next: Org): Promise<void> {
  const [old] = await tx
    .select()
    .from(clerkOrganizations)
    .where(eq(clerkOrganizations.id, next.id));
  if (!old || !isStale(old, next)) {
    const row = next.deletedAt && old ? { ...next, name: old.name } : next;
    await tx
      .insert(clerkOrganizations)
      .values(row)
      .onConflictDoUpdate({ target: clerkOrganizations.id, set: row });
    await updateWorkspace(tx, next);
  }
  if (next.deletedAt) await closeMemberships(tx, next.id);
}
