import { clerkMemberships, users, workspaces } from "@schema";
import { eq } from "void/db";

import { closeMemberships } from "./close-memberships";
import type { DirectoryTx } from "./directory-write";
import { isStale } from "./is-stale";
import { revokeRepoTokens } from "./revoke-repo-tokens";

/** One organization membership as Clerk has it. */
export type Member = typeof clerkMemberships.$inferSelect;

/** End the repo tokens a person had in the workspace they left. */
async function revokeAccess(tx: DirectoryTx, member: Member, at: Date): Promise<void> {
  const [workspace] = await tx
    .select({ id: workspaces.id })
    .from(workspaces)
    .where(eq(workspaces.clerkOrgId, member.orgId));
  const [user] = await tx
    .select({ id: users.id })
    .from(users)
    .where(eq(users.clerkUserId, member.clerkUserId));
  if (workspace && user) {
    await revokeRepoTokens(tx, at, { userId: user.id, workspaceId: workspace.id });
  }
}

/** Save a membership's latest revision. One membership never moves to another person or organization. */
export async function putMember(tx: DirectoryTx, next: Member): Promise<void> {
  const [old] = await tx.select().from(clerkMemberships).where(eq(clerkMemberships.id, next.id));
  if (old && isStale(old, next)) return;
  if (old && (old.clerkUserId !== next.clerkUserId || old.orgId !== next.orgId)) {
    throw new Error("Invalid membership identity");
  }
  await tx
    .insert(clerkMemberships)
    .values(next)
    .onConflictDoUpdate({ target: clerkMemberships.id, set: next });
  if (next.deletedAt) {
    await revokeAccess(tx, next, next.deletedAt);
    return;
  }
  // A late event must not open a membership of a deleted organization.
  await closeMemberships(tx, next.orgId);
}
