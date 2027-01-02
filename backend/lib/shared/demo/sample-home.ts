import { dailySeries } from "@/lib/console/daily-series";
import { dayOf } from "@/lib/console/day-of";
import { BUSIEST_LIMIT } from "@/lib/console/stats";
import type { HomeData, MessageDetail } from "@/lib/console/types";

import { SAMPLE_AGENTS, SAMPLE_MESSAGES, SAMPLE_SETTINGS } from "./data";

const ACTIVITY_LIMIT = 5;

/** The messages of each day, as of the newest message. */
function messagesPerDay(): number[] {
  const days = SAMPLE_MESSAGES.map((message) => dayOf(message.receivedAt));
  const rows = [...new Set(days)].map((day) => ({
    day,
    count: days.filter((other) => other === day).length,
  }));
  return dailySeries(rows, Math.max(...days));
}

const storedBytes = (message: MessageDetail): number =>
  message.files.reduce((total, file) => total + file.sizeBytes, message.body.length);

const busiest: HomeData["busiest"] = SAMPLE_AGENTS.filter((agent) => agent.messageCount > 0)
  .map(({ slug, name, messageCount }) => ({ slug, name, count: messageCount }))
  .toSorted((left, right) => right.count - left.count || left.slug.localeCompare(right.slug))
  .slice(0, BUSIEST_LIMIT);

/** Home's numbers, counted from the sample messages as of the newest one. */
export const SAMPLE_HOME: HomeData = {
  agentCount: SAMPLE_AGENTS.length,
  activeAgents: SAMPLE_AGENTS.length,
  deactivatedAgents: 0,
  days: messagesPerDay(),
  messageCount: SAMPLE_MESSAGES.length,
  storedBytes: SAMPLE_MESSAGES.reduce((total, message) => total + storedBytes(message), 0),
  busiest,
  activity: SAMPLE_SETTINGS.audit.slice(0, ACTIVITY_LIMIT),
  deliveryOn: true,
  creation: null,
};
