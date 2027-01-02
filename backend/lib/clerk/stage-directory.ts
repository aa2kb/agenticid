import type { ClerkClient, Organization } from "@clerk/backend";

import type { ClerkProfile } from "../directory/put-user";
import { checkRemoval } from "./check-removal";
import { clerkProfile } from "./clerk-profile";
import { completeListing, PAGE_SIZE } from "./complete-listing";
import { confirmMissing } from "./confirm-missing";
import { knownDirectory } from "./known-directory";
import { stageMemberships } from "./stage-memberships";
import type { StagedMemberships } from "./stage-memberships";

/** Everything Clerk has, and what we have that Clerk confirmed is gone. */
export type Snapshot = StagedMemberships & {
  profiles: ClerkProfile[];
  groups: Organization[];
  /** People whose account no longer exists. */
  gone: string[];
  /** Organizations that no longer exist. */
  closed: string[];
};

/** Reads a complete snapshot of Clerk without changing anything here. Anything missing or unusual stops it. */
export async function stageDirectory(api: ClerkClient): Promise<Snapshot> {
  const [{ userIds, orgIds, roster }, people, groups] = await Promise.all([
    knownDirectory(),
    completeListing(async (offset) => api.users.getUserList({ limit: PAGE_SIZE, offset })),
    completeListing(async (offset) =>
      api.organizations.getOrganizationList({ limit: PAGE_SIZE, offset }),
    ),
  ]);
  const gone = await confirmMissing("user", { known: userIds, listed: people }, async (id) =>
    api.users.getUser(id),
  );
  const closed = await confirmMissing(
    "organization",
    { known: orgIds, listed: groups },
    async (organizationId) => api.organizations.getOrganization({ organizationId }),
  );
  checkRemoval(gone.length, userIds.length);
  checkRemoval(closed.length, orgIds.length);
  const memberships = await stageMemberships(api, groups.keys(), roster);
  const profiles = [...people.values()].map((user) => clerkProfile(user));
  return { ...memberships, profiles, groups: [...groups.values()], gone, closed };
}
