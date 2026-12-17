import type { AgentEntry, ManagerRef } from "./types";

export type ReportGroup = { key: string; manager: ManagerRef; reports: AgentEntry[] };

/**
 * Agents grouped by manager: one level per group, so long chains and uneven branches stay flat.
 * Managers without a manager come first. `alone` has neither a manager nor reports.
 */
export function reportGroups(agents: AgentEntry[]): { groups: ReportGroup[]; alone: AgentEntry[] } {
  const groups = new Map<string, ReportGroup>();
  for (const agent of agents) {
    if (!agent.manager) continue;
    const key = agent.manager.slug ?? "unknown";
    const group = groups.get(key) ?? { key, manager: agent.manager, reports: [] };
    group.reports.push(agent);
    groups.set(key, group);
  }
  const isTop = (g: ReportGroup) => agents.some((a) => a.slug === g.key && !a.manager);
  return {
    groups: [...groups.values()].sort((a, b) => Number(isTop(b)) - Number(isTop(a)) || a.manager.name.localeCompare(b.manager.name)),
    alone: agents.filter((a) => !a.manager && !groups.has(a.slug)),
  };
}
