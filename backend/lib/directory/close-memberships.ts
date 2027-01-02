import { clerkMemberships, clerkOrganizations } from "@schema";
import { and, eq, isNotNull, isNull, sql } from "void/db";

import type { DirectoryTx } from "./directory-write";

/**
 * Clerk may send no event per member when an organization is deleted.
 * Closes every open membership of deleted organizations and says how many.
 */
export async function closeMemberships(tx: DirectoryTx, orgId?: string): Promise<number> {
  const closed = await tx
    .update(clerkMemberships)
    .set({
      deletedAt: clerkOrganizations.deletedAt,
      clerkUpdatedAt: sql`greatest(${clerkMemberships.clerkUpdatedAt}, ${clerkOrganizations.deletedAt})`,
    })
    .from(clerkOrganizations)
    .where(
      and(
        eq(clerkMemberships.orgId, clerkOrganizations.id),
        isNotNull(clerkOrganizations.deletedAt),
        isNull(clerkMemberships.deletedAt),
        orgId ? eq(clerkOrganizations.id, orgId) : undefined,
      ),
    )
    .returning({ id: clerkMemberships.id });
  return closed.length;
}
