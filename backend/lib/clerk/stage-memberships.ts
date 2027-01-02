import type { ClerkClient, OrganizationMembership } from "@clerk/backend";

import type { Member } from "../directory/put-member";
import { checkRemoval } from "./check-removal";
import { completeListing, PAGE_SIZE } from "./complete-listing";

/** The memberships to save and the ones to close. */
export type StagedMemberships = { active: Member[]; removed: Member[] };

function readMember(member: OrganizationMembership, orgId: string): Member {
  if (member.organization.id !== orgId || !member.publicUserData?.userId || !member.updatedAt) {
    throw new Error("Incomplete membership");
  }
  return {
    id: member.id,
    orgId,
    clerkUserId: member.publicUserData.userId,
    role: member.role,
    clerkUpdatedAt: new Date(member.updatedAt),
    deletedAt: null,
  };
}

/** The memberships of one organization in Clerk; of one person when given. */
async function listMembers(
  api: ClerkClient,
  organizationId: string,
  clerkUserId?: string,
): Promise<Map<string, OrganizationMembership>> {
  const person = clerkUserId === undefined ? {} : { userId: [clerkUserId] };
  return completeListing(async (offset) =>
    api.organizations.getOrganizationMembershipList({
      organizationId,
      limit: PAGE_SIZE,
      offset,
      ...person,
    }),
  );
}

/** Compares the open memberships we know with Clerk's. One that is gone is looked up a second time before it may close. */
export async function stageMemberships(
  api: ClerkClient,
  organizationIds: Iterable<string>,
  roster: readonly Member[],
): Promise<StagedMemberships> {
  const removed: Member[] = [];
  const active: Member[] = [];
  for (const orgId of organizationIds) {
    const present = await listMembers(api, orgId);
    for (const member of present.values()) active.push(readMember(member, orgId));
    for (const row of roster) {
      if (row.orgId !== orgId || present.has(row.id)) continue;
      // Clerk exposes memberships as a collection. Confirm the exact user and organization a second time.
      const exact = await listMembers(api, orgId, row.clerkUserId);
      if (exact.has(row.id)) throw new Error("Missing member in snapshot");
      removed.push(row);
    }
  }
  checkRemoval(removed.length, roster.length);
  return { active, removed };
}
