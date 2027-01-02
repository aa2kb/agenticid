import { messages } from "@schema";
import { asc, desc, eq } from "void/db";

import type { Actor } from "../keys/actor";
import type { ThreadGroup } from "./group-threads";
import { selectOwn } from "./select-own";
import type { MailPerson } from "./stored-people";

export type ThreadSummary = {
  id: string;
  subject: string;
  messageCount: number;
  unreadCount: number;
  lastAt: string;
  lastSnippet: string;
  lastFrom: MailPerson;
};

/** A conversation as the list shows it: the subject of its first message and the sender and words of its latest. */
export async function summarizeThread(actor: Actor, group: ThreadGroup): Promise<ThreadSummary> {
  const where = [eq(messages.threadId, group.threadId)];
  const oldest = [asc(messages.receivedAt), asc(messages.id)];
  const newest = [desc(messages.receivedAt), desc(messages.id)];
  const [first] = await selectOwn(actor, { where, order: oldest, limit: 1 });
  const [latest] = await selectOwn(actor, { where, order: newest, limit: 1 });
  if (!first || !latest) throw new Error("A listed conversation has no messages");
  return {
    id: group.threadId,
    subject: first.subject,
    messageCount: group.total,
    unreadCount: group.unread,
    lastAt: latest.receivedAt.toISOString(),
    lastSnippet: latest.snippet,
    lastFrom: { address: latest.fromAddress, name: latest.fromName },
  };
}
