import type { User } from "@schema";

import type { AgentCreation, AgentEntry, Console } from "@/lib/console/types";

import { liveConsole } from "../console";
import { listAgents } from "../inbox/list-agents";
import { workspaceForOrg } from "../workspaces";
import { creationFor } from "./creation-for";

type AgentListPage = { console: Console; agents: AgentEntry[]; creation: AgentCreation | null };

/** The Agents screen: the list, and who may add to it (POST /api/agents checks again). */
export async function agentListPage(
  user: User,
  orgId: string | null,
  orgRole: string | null,
): Promise<AgentListPage> {
  const workspace = await workspaceForOrg(orgId);
  const agents = workspace ? await listAgents(workspace.id) : [];
  return {
    console: await liveConsole(user, workspace, agents),
    agents,
    creation: creationFor(workspace, orgRole),
  };
}
