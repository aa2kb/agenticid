import type { AgentEntry } from "@/lib/console/types";

import { SAMPLE_AGENTS } from "./data";

/** One sample agent with the agents that report to it, or null when there is no such agent. */
export const sampleAgent = (slug: string): { agent: AgentEntry | null; reports: AgentEntry[] } => ({
  agent: SAMPLE_AGENTS.find((agent) => agent.slug === slug) ?? null,
  reports: SAMPLE_AGENTS.filter((agent) => agent.manager?.slug === slug),
});
