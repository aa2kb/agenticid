import { agentsById } from "../teams/agents-by-id";

/** The name of an agent of the workspace, as an item's details show it. */
export async function agentName(workspaceId: string, agentId: string): Promise<string> {
  const people = await agentsById(workspaceId, [agentId]);
  return people.get(agentId)?.displayName ?? "Unknown agent";
}
