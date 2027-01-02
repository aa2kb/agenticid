import { agents, messages } from "@schema";
import { and, asc, count, desc, eq, gte } from "void/db";

import { BUSIEST_LIMIT } from "@/lib/console/stats";
import type { HomeStats } from "@/lib/console/types";
import { db } from "@/server/database";

import { firstDay } from "./first-day";

const BUSIEST_DAYS = 30;

/** The agents with the most mail in the last 30 days, most first. */
export async function busiestAgents(
  workspaceId: string,
  today: number,
): Promise<HomeStats["busiest"]> {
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
        gte(messages.receivedAt, firstDay(today, BUSIEST_DAYS)),
      ),
    )
    .groupBy(agents.id)
    .orderBy(desc(received), asc(agents.slug))
    .limit(BUSIEST_LIMIT);
}
