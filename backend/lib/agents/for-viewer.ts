import type { Actor } from "../keys/actor";
import { isManager } from "../keys/is-manager";
import type { AgentTeamRef } from "./agent-teams-for";
import type { ApiAgent } from "./to-api-agent";

/** What every key may know about an agent. */
export type AgentEntry = Omit<ApiAgent, "manager" | "canCreateTeams"> & { teams: AgentTeamRef[] };
/** What manager keys see of it. */
export type DirectoryAgent = ApiAgent & { teams: AgentTeamRef[] };

/** The agent as the caller may see it: only managers learn who holds `agents:write` or may create teams (ruling: docs/agent-api.md). */
export function forViewer(actor: Actor, agent: DirectoryAgent): DirectoryAgent | AgentEntry {
  if (isManager(actor)) return agent;
  const { manager: _hidden, canCreateTeams: _also, ...entry } = agent;
  return entry;
}
