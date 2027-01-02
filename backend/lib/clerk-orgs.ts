import { clerkMemberships as members, clerkOrganizations as orgs } from "@schema";
import { and, eq } from "void/db";

import { clerkClient } from "./clerk/clerk-client";
import { db } from "./database";
import { directoryReady } from "./directory/directory-ready";
import { liveMember } from "./directory/live-member";

const PAGE_SIZE = 100;
/** Where reading Clerk stops for one organization. */
const MAX_MEMBERS = 2000;

async function readFromClerk(organizationId: string): Promise<string[]> {
  const api = clerkClient().organizations;
  const ids: string[] = [];
  for (let offset = 0; offset < MAX_MEMBERS; offset += PAGE_SIZE) {
    const { data } = await api.getOrganizationMembershipList({
      organizationId,
      limit: PAGE_SIZE,
      offset,
    });
    for (const { publicUserData } of data) {
      if (publicUserData?.userId) ids.push(publicUserData.userId);
    }
    if (data.length < PAGE_SIZE) break;
  }
  return ids;
}

/**
 * Clerk user ids of everyone in the organization. A workspace's people are the members of its organization: read from our
 * directory, or from Clerk until the directory is complete.
 */
export async function memberClerkIds(orgId: string): Promise<string[]> {
  if (!(await directoryReady())) return readFromClerk(orgId);
  const rows = await db
    .select({ id: members.clerkUserId })
    .from(members)
    .innerJoin(orgs, eq(orgs.id, members.orgId))
    .where(and(liveMember, eq(members.orgId, orgId)));
  return rows.map(({ id }) => id);
}
