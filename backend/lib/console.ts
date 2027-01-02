import type { User } from "@schema";

import type { AgentRef, Console } from "@/lib/console/types";

import { agentRefs } from "./console/agent-refs";
import { listAgents } from "./inbox/list-agents";
import { workspaceSetup } from "./workspace-setup";
import type { Workspace } from "./workspaces";

const agentsOf = async (workspace: Workspace | null): Promise<AgentRef[]> =>
  workspace ? listAgents(workspace.id) : [];

/**
 * What every signed-in console page shares: the session's workspace, its person and its agents.
 * `known`: the workspace's agents, when the page has read them already.
 */
export async function liveConsole(
  user: User,
  workspace: Workspace | null,
  known?: AgentRef[],
): Promise<Console> {
  const agents = agentRefs(known ?? (await agentsOf(workspace)));
  const name = `${user.firstName} ${user.lastName}`.trim();
  return {
    mode: "live",
    basePath: "",
    workspaceName: workspace?.name ?? null,
    ...(workspace?.clerkOrgId ? { orgId: workspace.clerkOrgId } : {}),
    account: { name: name || user.email, email: user.email },
    agents,
    ...(workspace ? {} : { setup: await workspaceSetup(user) }),
  };
}
