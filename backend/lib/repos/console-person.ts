import { ApiProblemError } from "../api/problem";
import type { Actor } from "../keys/actor";
import { workspaceForOrg } from "../workspaces";

/** The signed-in person as the Repositories API knows them: a member of the workspace, and no agent. */
export async function consolePerson(orgId: string | null, userId: string): Promise<Actor> {
  const workspace = await workspaceForOrg(orgId);
  if (!workspace) throw new ApiProblemError(403, "forbidden", "This team is not available");
  return {
    workspaceId: workspace.id,
    workspaceSlug: workspace.slug,
    mailDomain: workspace.mailDomain,
    agentId: "",
    keyId: "",
    scopes: [],
    userId,
  };
}
