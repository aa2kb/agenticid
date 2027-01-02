import { messages } from "@schema";
import { and, count, eq, gte, sql } from "void/db";

import { dailySeries } from "@/lib/console/daily-series";
import { CHART_DAYS, DAY_MS } from "@/lib/console/stats";
import { db } from "@/server/database";

import { firstDay } from "./first-day";

/** Messages of each UTC day in Home's chart, oldest first, ending `today`. */
export async function messagesPerDay(workspaceId: string, today: number): Promise<number[]> {
  // The day length is written into the query: bound as a number it would divide as a fraction on D1.
  const day = sql<number>`cast(${messages.receivedAt} / ${sql.raw(String(DAY_MS))} as integer)`;
  const rows = await db
    .select({ day, count: count() })
    .from(messages)
    .where(
      and(
        eq(messages.workspaceId, workspaceId),
        gte(messages.receivedAt, firstDay(today, CHART_DAYS)),
      ),
    )
    .groupBy(day);
  return dailySeries(rows, today);
}
