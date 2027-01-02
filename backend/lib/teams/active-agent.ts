import { ApiProblemError } from "../api/problem";
import { agentsById } from "./agents-by-id";
import type { AgentLite } from "./agents-by-id";

/** An agent that can be given a team or a role; 422 when it is unknown or not active. */
export async function activeAgent(workspaceId: string, agentId: string): Promise<AgentLite> {
  const found = await agentsById(workspaceId, [agentId]);
  const agent = found.get(agentId);
  if (agent?.status !== "active") {
    throw new ApiProblemError(422, "invalid_agent", "Pick an active agent of this workspace");
  }
  return agent;
}
