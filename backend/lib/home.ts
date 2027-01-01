/** Home's numbers: counts of one workspace's own rows (mail received and sent), by UTC day. */
import { agents, attachments, messages } from "@schema";
import { and, asc, count, desc, eq, gte, sql, sum } from "void/db";

import { BUSIEST_LIMIT, CHART_DAYS, DAY_MS, dailySeries, dayOf } from "@/lib/console/stats";
import type { HomeStats } from "@/lib/console/types";
import { db } from "@/server/database";

import { listAudit } from "./audit";

export const BUSIEST_DAYS = 30;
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

/** The first moment of the `days` UTC days ending `today`. */
const since = (today: number, days: number): Date => new Date((today - days + 1) * DAY_MS);

export async function agentCounts(workspaceId: string, includeTotal = false) {
  const rows = await db
    .select({ status: agents.status, count: count() })
    .from(agents)
    .where(eq(agents.workspaceId, workspaceId))
    .groupBy(agents.status);
  const of = (status: "active" | "deactivated"): number =>
    rows.find((r) => r.status === status)?.count ?? 0;
  return {
    ...(includeTotal ? { agentCount: rows.reduce((total, row) => total + row.count, 0) } : {}),
    activeAgents: of("active"),
    deactivatedAgents: of("deactivated"),
  };
}

export async function messagesPerDay(workspaceId: string, today: number): Promise<number[]> {
  // The day length is written into the query: bound as a number it would divide as a fraction on D1.
  const day = sql<number>`cast(${messages.receivedAt} / ${sql.raw(String(DAY_MS))} as integer)`;
  const rows = await db
    .select({ day, count: count() })
    .from(messages)
    .where(
      and(
        eq(messages.workspaceId, workspaceId),
        gte(messages.receivedAt, since(today, CHART_DAYS)),
      ),
    )
    .groupBy(day);
  return dailySeries(rows, today);
}

/** All messages ever, received and sent, and what they take up: the raw mails plus the attachments stored beside them. */
async function storedMail(
  workspaceId: string,
): Promise<{ messageCount: number; storedBytes: number }> {
  const [[mail], [files]] = await Promise.all([
    db
      .select({ count: count(), bytes: sum(messages.sizeBytes) })
      .from(messages)
      .where(eq(messages.workspaceId, workspaceId)),
    db
      .select({ bytes: sum(attachments.sizeBytes) })
      .from(attachments)
      .where(eq(attachments.workspaceId, workspaceId)),
  ]);
  return {
    messageCount: mail?.count ?? 0,
    storedBytes: Number(mail?.bytes ?? 0) + Number(files?.bytes ?? 0),
  };
}

export async function busiestAgents(
  workspaceId: string,
  today: number,
): Promise<{ slug: string; name: string; count: number }[]> {
  const received = count();
  return db
    .select({ slug: agents.slug, name: agents.displayName, count: received })
    .from(messages)
    .innerJoin(
      agents,
      and(eq(agents.id, messages.agentId), eq(agents.workspaceId, messages.workspaceId)),
    )
    .where(
      and(
        eq(messages.workspaceId, workspaceId),
        gte(messages.receivedAt, since(today, BUSIEST_DAYS)),
      ),
    )
    .groupBy(agents.id)
    .orderBy(desc(received), asc(agents.slug))
    .limit(BUSIEST_LIMIT);
}

export async function homeStats(workspaceId: string, now = Date.now()): Promise<HomeStats> {
  const today = dayOf(now);
  const [counts, days, stored, busiest, activity] = await Promise.all([
    agentCounts(workspaceId),
    messagesPerDay(workspaceId, today),
    storedMail(workspaceId),
    busiestAgents(workspaceId, today),
    listAudit(workspaceId, ACTIVITY_LIMIT),
  ]);
  return { ...counts, days, ...stored, busiest, activity };
}
