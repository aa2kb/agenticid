import { dailySeries } from "@/lib/console/daily-series";
import { dayOf } from "@/lib/console/day-of";
import type { HomeStats } from "@/lib/console/types";

import { listAudit } from "./audit";
import { agentCounts } from "./home/agent-counts";
import { busiestAgents } from "./home/busiest-agents";
import { messagesPerDay } from "./home/messages-per-day";
import { storedMail } from "./home/stored-mail";

export const ACTIVITY_LIMIT = 8;

export const NO_STATS: HomeStats = {
  activeAgents: 0,
  deactivatedAgents: 0,
  days: dailySeries([], 0),
  messageCount: 0,
  storedBytes: 0,
  busiest: [],
  activity: [],
};

/** Home's numbers: counts of one workspace's own rows (mail received and sent), by UTC day. */
export async function homeStats(workspaceId: string, now = Date.now()): Promise<HomeStats> {
  const today = dayOf(now);
  const [counts, days, stored, busiest, activity] = await Promise.all([
    agentCounts(workspaceId),
    messagesPerDay(workspaceId, today),
    storedMail(workspaceId),
    busiestAgents(workspaceId, today),
    listAudit(workspaceId, ACTIVITY_LIMIT),
  ]);
  const { activeAgents, deactivatedAgents } = counts;
  return { activeAgents, deactivatedAgents, days, ...stored, busiest, activity };
}
