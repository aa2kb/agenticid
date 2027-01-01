import type { AgentLite } from "../teams/agents-by-id";

/** An agent of the workspace as a small reference. */
export type AgentRef = { id: string; slug: string; name: string };

/** One of the loaded agents as a reference; null for nobody and for an agent that is gone. */
export function agentRef(
  people: ReadonlyMap<string, AgentLite>,
  id: string | null,
): AgentRef | null {
  const agent = people.get(id ?? "");
  return agent ? { id: agent.id, slug: agent.slug, name: agent.displayName } : null;
}
