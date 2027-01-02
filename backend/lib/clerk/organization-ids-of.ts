import { clerkMemberships as members, clerkOrganizations as orgs } from "@schema";
import { and, eq } from "void/db";

import { db } from "../database";
import { directoryReady } from "../directory/directory-ready";
import { liveMember } from "../directory/live-member";
import { clerkClient } from "./clerk-client";

/** The organizations the user belongs to. */
export async function organizationIdsOf(clerkUserId: string): Promise<string[]> {
  if (await directoryReady()) {
    const rows = await db
      .select({ id: members.orgId })
      .from(members)
      .innerJoin(orgs, eq(orgs.id, members.orgId))
      .where(and(liveMember, eq(members.clerkUserId, clerkUserId)));
    return rows.map(({ id }) => id);
  }
  const memberships = await clerkClient().users.getOrganizationMembershipList({
    userId: clerkUserId,
    limit: 100,
  });
  return memberships.data.map(({ organization }) => organization.id);
}
