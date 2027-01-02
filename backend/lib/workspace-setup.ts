/** What a signed-in person without an active workspace can do: open one of theirs, or create one. */
import type { User } from "@schema";

import type { WorkspaceSetup } from "@/lib/console/types";

import { organizationIdsOf } from "./clerk/organization-ids-of";
import { logFailure } from "./log-failure";
import { reachedWorkspaceLimit } from "./reached-workspace-limit";
import { mayCreateWorkspace } from "./workspace-creators";
import type { Workspace } from "./workspaces";
import { workspacesForOrgs } from "./workspaces-for-orgs";

/** The organizations of this person, or null when they could not be read. */
async function organizationsOf(clerkUserId: string): Promise<string[] | null> {
  try {
    return await organizationIdsOf(clerkUserId);
  } catch (error) {
    return logFailure("Could not list organizations", "error")(error);
  }
}

const choice = ({ clerkOrgId, name }: Workspace): WorkspaceSetup["open"] =>
  clerkOrgId === null ? [] : [{ orgId: clerkOrgId, name }];

/** The workspaces this person may open, and whether they may create one. */
export async function workspaceSetup(user: User): Promise<WorkspaceSetup> {
  const orgIds = user.clerkUserId ? await organizationsOf(user.clerkUserId) : [];
  // Unknown memberships: offering "create" now could give a member a workspace they did not need.
  if (!orgIds) return { open: [], canCreate: false, unchecked: true };
  const mine = await workspacesForOrgs(orgIds);
  const open = mine.flatMap((workspace) => choice(workspace));
  const allowed = mayCreateWorkspace(user.email);
  const atLimit = allowed && (await reachedWorkspaceLimit(user.id));
  return { open, canCreate: allowed && !atLimit, ...(atLimit ? { atLimit } : {}) };
}
