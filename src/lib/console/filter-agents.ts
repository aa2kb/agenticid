import type { AgentEntry } from "./types";

/** Agents whose name or address contains the search text, limited to one status and team unless "all". */
export function filterAgents(agents: AgentEntry[], search: string, status: string, team = "all"): AgentEntry[] {
  const text = search.trim().toLowerCase();
  return agents.filter(
    (a) =>
      (status === "all" || a.status === status) &&
      (team === "all" || a.team === team) &&
      `${a.name} ${a.address}`.toLowerCase().includes(text),
  );
}
