import { messages } from "@schema";
import type { SQL } from "void/db";
import { and, eq, inArray, or, sql } from "void/db";

import { db } from "@/server/database";

import { messageIdsOf } from "./message-ids-of";

type Owner = { workspaceId: string; agentId: string };
type Answered = { inReplyTo: string; referencesHeader: string };

const MAX_CANDIDATES = 10;

const plain = (id: string): string => id.replaceAll(/^<|>$/g, "");
const spaced = (ids: string): string => ` ${ids} `;

/** The ids a reply to this message can name, answered first, then the references from the newest. */
function candidatesOf({ inReplyTo, referencesHeader }: Answered): string[] {
  const references = messageIdsOf(referencesHeader).toReversed();
  return [...new Set([...messageIdsOf(inReplyTo), ...references])].slice(0, MAX_CANDIDATES);
}

const isSentAs = (id: string): SQL =>
  sql`strpos(' ' || ${messages.providerMessageId} || ' ', ${spaced(plain(id))}) > 0`;

/**
 * The conversation a message belongs to: that of the message it answers (In-Reply-To, then References, newest first), looked
 * up among the same agent's own mail. Null when it answers none of them: it then starts a thread of its own, whose id is the
 * id of its first message.
 */
export async function findThreadId(
  { workspaceId, agentId }: Owner,
  answered: Answered,
): Promise<string | null> {
  const candidates = candidatesOf(answered);
  if (candidates.length === 0) return null;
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
        or(
          inArray(messages.messageIdHeader, candidates),
          ...candidates.map((candidate) => isSentAs(candidate)),
        ),
      ),
    );
  for (const candidate of candidates) {
    const hit = rows.find(
      ({ header, provider }) =>
        header === candidate || spaced(provider).includes(spaced(plain(candidate))),
    );
    if (hit?.threadId) return hit.threadId;
  }
  return null;
}
