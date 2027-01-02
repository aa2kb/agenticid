import { agents, messages } from "@schema";
import { desc, eq } from "void/db";

import type { MessagePage } from "@/lib/console/types";

import { containsText } from "./contains-text";
import { messageCursor } from "./message-cursor";
import { olderThan } from "./older-than";
import { searchText } from "./search-text";
import { selectMessages } from "./select-messages";
import { toInboxMessage } from "./to-inbox-message";

export const PAGE_SIZE = 25;

type MessageFilter = {
  agentSlug?: string | null | undefined;
  q?: string | undefined;
  before?: string | undefined;
};

const searched = [messages.subject, messages.fromName, messages.fromAddress, messages.toJson];

/** A page of the workspace's mail, newest first, optionally of one agent, matching a search, and after a cursor. */
export async function listMessages(
  workspaceId: string,
  { agentSlug, q: query, before }: MessageFilter = {},
): Promise<MessagePage> {
  const text = searchText(query);
  const rows = await selectMessages(workspaceId, {
    where: [
      agentSlug ? eq(agents.slug, agentSlug) : undefined,
      text ? containsText(searched, text) : undefined,
      olderThan(before),
    ],
    order: [desc(messages.receivedAt), desc(messages.id)],
    limit: PAGE_SIZE + 1,
  });
  const page = rows.slice(0, PAGE_SIZE).map((row) => toInboxMessage(row));
  const last = page.at(-1);
  const hasMore = rows.length > PAGE_SIZE && last !== undefined;
  return {
    messages: page,
    next: hasMore ? messageCursor.write({ at: last.receivedAt, id: last.id }) : null,
  };
}
