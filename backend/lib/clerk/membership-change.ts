import type { OrganizationMembershipJSON } from "@clerk/backend";

import { putMember } from "../directory/put-member";
import type { DirectoryChange } from "./directory-change";
import { validDate } from "./valid-date";

/** Saves a membership, or closes it when the event says since when it is gone. */
export function membershipChange(
  membership: OrganizationMembershipJSON,
  deletedAt: Date | null,
): DirectoryChange {
  const { id, organization, public_user_data: person, role } = membership;
  if (!person.user_id || !organization.id || !role) throw new Error("Incomplete membership");
  const member = {
    id,
    orgId: organization.id,
    clerkUserId: person.user_id,
    role,
    clerkUpdatedAt: deletedAt ?? validDate(membership.updated_at),
    deletedAt,
  };
  return async (tx) => putMember(tx, member);
}
