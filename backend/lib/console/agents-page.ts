import type { User } from "@schema";

import type { AgentEntry, Console } from "@/lib/console/types";

import { liveConsole } from "../console";
import { listAgents } from "../inbox/list-agents";
import { workspaceForOrg } from "../workspaces";

/** The org chart: every agent of the session's workspace. */
export async function agentsPage(
  user: User,
  orgId: string | null,
): Promise<{ console: Console; agents: AgentEntry[] }> {
  const workspace = await workspaceForOrg(orgId);
  const agents = workspace ? await listAgents(workspace.id) : [];
  return { console: await liveConsole(user, workspace, agents), agents };
}
