import { clerkMemberships, clerkOrganizations } from "@schema";
import { and, desc, eq } from "void/db";

import { db } from "@/server/database";

import { liveMember } from "./live-member";

/** A person's role in an organization, or null when they are not a member. The newest revision counts. */
export async function membership(userId: string, orgId: string): Promise<string | null> {
  const [row] = await db
    .select({ role: clerkMemberships.role })
    .from(clerkMemberships)
    .innerJoin(clerkOrganizations, eq(clerkMemberships.orgId, clerkOrganizations.id))
    .where(
      and(liveMember, eq(clerkMemberships.clerkUserId, userId), eq(clerkMemberships.orgId, orgId)),
    )
    .orderBy(desc(clerkMemberships.clerkUpdatedAt))
    .limit(1);
  return row?.role ?? null;
}
