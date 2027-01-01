/** What a signed-in person without an active workspace can do: open one of theirs, or create one. */
import type { User } from "@schema";

import type { WorkspaceSetup } from "@/lib/console/types";

import { organizationIdsOf } from "./clerk-orgs";
import { logFailure } from "./log-failure";
import { mayCreateWorkspace } from "./workspace-creators";
import { reachedWorkspaceLimit, workspacesForOrgs } from "./workspaces";

export async function workspaceSetup(user: User): Promise<WorkspaceSetup> {
  const orgIds = user.clerkUserId
    ? await organizationIdsOf(user.clerkUserId).catch(
        logFailure("Could not list organizations", "error"),
      )
    : [];
  // Unknown memberships: offering "create" now could give a member a workspace they did not need.
  if (!orgIds) return { open: [], canCreate: false, unchecked: true };
  const open = (await workspacesForOrgs(orgIds)).map((w) => ({
    orgId: w.clerkOrgId as string,
    name: w.name,
  }));
  const allowed = mayCreateWorkspace(user.email);
  const atLimit = allowed && (await reachedWorkspaceLimit(user.id));
  return { open, canCreate: allowed && !atLimit, ...(atLimit ? { atLimit } : {}) };
}
