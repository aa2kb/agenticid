import { createClerkClient } from "@clerk/backend";
import type { ClerkClient } from "@clerk/backend";
/** The Clerk Organization calls. A workspace's members are the members of its organization. */
import { clerkMemberships as members, clerkOrganizations as orgs } from "@schema";
import { and, eq } from "void/db";

import { clerkKeys } from "./auth-config";
import { db } from "./database";
import { directoryReady } from "./directory/directory-ready";
import { liveMember } from "./directory/live-member";

function client(): ClerkClient {
  const { secretKey, publishableKey } = clerkKeys();
  return createClerkClient({ secretKey, publishableKey });
}

/** Creates an organization with the user as its admin; returns its id. */
export async function createOrganization(
  name: string,
  creatorClerkUserId: string,
): Promise<string> {
  const organization = await client().organizations.createOrganization({
    name,
    createdBy: creatorClerkUserId,
  });
  return organization.id;
}

export async function deleteOrganization(orgId: string): Promise<void> {
  await client().organizations.deleteOrganization(orgId);
}

/** Membership alone can outlive an account ban. Read the exact identity, never an email lookup. */
export async function accountEnabled(clerkUserId: string): Promise<boolean> {
  const user = await client().users.getUser(clerkUserId);
  return user.id === clerkUserId && user.banned === false;
}

/** The organizations the user belongs to. */
export async function organizationIdsOf(clerkUserId: string): Promise<string[]> {
  if (await directoryReady()) {
    const rows = await db
      .select({ id: members.orgId })
      .from(members)
      .innerJoin(orgs, eq(orgs.id, members.orgId))
      .where(and(liveMember, eq(members.clerkUserId, clerkUserId)));
    return rows.map((r) => r.id);
  }
  const memberships = await client().users.getOrganizationMembershipList({
    userId: clerkUserId,
    limit: 100,
  });
  return memberships.data.map((membership) => membership.organization.id);
}

/** Clerk user ids of everyone in the organization (the people of a workspace). */
export async function memberClerkIds(orgId: string): Promise<string[]> {
  if (await directoryReady()) {
    const rows = await db
      .select({ id: members.clerkUserId })
      .from(members)
      .innerJoin(orgs, eq(orgs.id, members.orgId))
      .where(and(liveMember, eq(members.orgId, orgId)));
    return rows.map((r) => r.id);
  }
  const ids: string[] = [];
  for (let offset = 0; offset < 2000; offset += 100) {
    const page = await client().organizations.getOrganizationMembershipList({
      organizationId: orgId,
      limit: 100,
      offset,
    });
    for (const m of page.data) if (m.publicUserData?.userId) ids.push(m.publicUserData.userId);
    if (page.data.length < 100) break;
  }
  return ids;
}
