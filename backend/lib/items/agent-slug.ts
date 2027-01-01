import { agentsById } from "../teams/agents-by-id";

/** The slug of an agent of the workspace, for a console link; null when there is none. */
export async function agentSlug(
  workspaceId: string,
  agentId: string | null,
): Promise<string | null> {
  if (!agentId) return null;
  const people = await agentsById(workspaceId, [agentId]);
  return people.get(agentId)?.slug ?? null;
}
