import type { AgentRef } from "@/lib/console/types";

/** Agents with only what the search menu and the pickers show. */
export const agentRefs = (agents: AgentRef[]): AgentRef[] =>
  agents.map(({ slug, name, address, avatar }) => ({ slug, name, address, avatar }));
