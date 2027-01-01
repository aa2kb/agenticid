type Agent = { name: string; slug: string };

/** Writes an agent with its slug, or other words when there is none. */
export function writeAgent(agent: Agent | null, none = "none"): string {
  return agent === null ? none : `${agent.name} (${agent.slug})`;
}
