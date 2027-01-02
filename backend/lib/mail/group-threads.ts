import { messages } from "@schema";
import type { SQL } from "void/db";
import { desc, sql } from "void/db";

import { db } from "@/server/database";

import { messageCursor } from "../inbox/message-cursor";
import type { Actor } from "../keys/actor";
import { mine } from "./mine";

export type ThreadPage = { limit: number; cursor?: string | undefined };
/** `last` is when its latest message was received or sent, in ms. */
export type ThreadGroup = { threadId: string; total: number; unread: number; last: number };

const last = sql<number>`max(${messages.receivedAt})`.mapWith(Number);

function afterCursor(cursor: string | undefined): SQL | undefined {
  const place = messageCursor.read(cursor);
  if (!place) return undefined;
  const { at, id } = place;
  return sql`(${last} < ${at} or (${last} = ${at} and ${messages.threadId} < ${id}))`;
}

/** Counts the agent's own mail by conversation, latest conversation first. */
export async function groupThreads(
  actor: Actor,
  { limit, cursor }: ThreadPage,
): Promise<ThreadGroup[]> {
  return db
    .select({
      threadId: messages.threadId,
      total: sql<number>`count(*)::integer`,
      unread: sql<number>`sum(case when ${messages.direction} = 'in' and ${messages.readAt} is null then 1 else 0 end)::integer`,
      last,
    })
    .from(messages)
    .where(mine(actor))
    .groupBy(messages.threadId)
    .having(afterCursor(cursor))
    .orderBy(desc(last), desc(messages.threadId))
    .limit(limit);
}
