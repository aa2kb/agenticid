import { messages } from "@schema";
import { and, count, eq, gte } from "void/db";

import { db } from "@/server/database";

import { ApiProblemError } from "../api/problem";
import type { Actor } from "../keys/actor";
import { MAX_SENT_PER_AGENT_PER_DAY } from "./limits";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Refuses with 429 when the agent has sent its limit in the last 24 hours. */
export async function requireRoom(actor: Actor): Promise<void> {
  const since = new Date(Date.now() - DAY_MS);
  const [row] = await db
    .select({ total: count() })
    .from(messages)
    .where(
      and(
        eq(messages.workspaceId, actor.workspaceId),
        eq(messages.agentId, actor.agentId),
        eq(messages.direction, "out"),
        gte(messages.receivedAt, since),
      ),
    );
  if ((row?.total ?? 0) < MAX_SENT_PER_AGENT_PER_DAY) return;
  throw new ApiProblemError(
    429,
    "send_limit",
    `An agent can send ${MAX_SENT_PER_AGENT_PER_DAY} messages in 24 hours. Try again later`,
  );
}
