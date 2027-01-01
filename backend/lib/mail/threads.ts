/**
 * Conversations. A message joins the thread of the message it answers (In-Reply-To, then References, newest
 * first), looked up among the same agent's own mail; any other message starts a thread of its own. The thread id is
 * the id of its first message.
 */
import { messages } from "@schema";
import type { SQL } from "drizzle-orm";
import { and, eq, inArray, or, sql } from "void/db";

import { db } from "@/server/database";

const MAX_CANDIDATES = 10;

/** `<id@host>` tokens of an In-Reply-To or References header, as written. */
export const messageIdsOf = (header: string): string[] => header.match(/<[^<>\s]{1,998}>/g) ?? [];

export const bracketed = (id: string): string => (id.startsWith("<") ? id : `<${id}>`);
const plain = (id: string): string => id.replaceAll(/^<|>$/g, "");

/** The ids a reply to this message can name, answered first, then the references from the newest. */
const candidatesOf = (inReplyTo: string, references: string): string[] =>
  [...new Set([...messageIdsOf(inReplyTo), ...messageIdsOf(references).toReversed()])].slice(
    0,
    MAX_CANDIDATES,
  );

export async function findThreadId(
  workspaceId: string,
  agentId: string,
  inReplyTo: string,
  references: string,
): Promise<string | null> {
  const candidates = candidatesOf(inReplyTo, references);
  if (candidates.length === 0) return null;
  const sent = (id: string): SQL =>
    sql`strpos(' ' || ${messages.providerMessageId} || ' ', ${` ${plain(id)} `}) > 0`;
  const rows = await db
    .select({
      threadId: messages.threadId,
      header: messages.messageIdHeader,
      provider: messages.providerMessageId,
    })
    .from(messages)
    .where(
      and(
        eq(messages.workspaceId, workspaceId),
        eq(messages.agentId, agentId),
        or(inArray(messages.messageIdHeader, candidates), ...candidates.map(sent)),
      ),
    );
  for (const candidate of candidates) {
    const hit = rows.find(
      (r) => r.header === candidate || ` ${r.provider} `.includes(` ${plain(candidate)} `),
    );
    if (hit?.threadId) return hit.threadId;
  }
  return null;
}
