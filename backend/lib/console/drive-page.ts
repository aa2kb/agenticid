import type { User } from "@schema";

import type { Console } from "@/lib/console/types";

import { liveConsole } from "../console";
import { listAgents } from "../inbox/list-agents";
import { workspaceForOrg } from "../workspaces";
import { agentRefs } from "./agent-refs";

export type ActingAgentPage = { console: Console; agent: string | null };

/** Drive: which agent the person acts as (the one named in ?agent=, else the first); the files load from /api/drives. */
export async function drivePage(
  user: User,
  orgId: string | null,
  query: { agent?: string | undefined },
): Promise<ActingAgentPage> {
  const workspace = await workspaceForOrg(orgId);
  const agents = workspace ? agentRefs(await listAgents(workspace.id)) : [];
  const named = agents.find((agent) => agent.slug === query.agent);
  const agent = named?.slug ?? agents[0]?.slug ?? null;
  return { console: await liveConsole(user, workspace, agents), agent };
}
