import { agents, mailboxes, messages } from "@schema";
import type { SQL } from "void/db";
import { and, eq } from "void/db";

import { db } from "@/server/database";

/** What the console reads of a message, with the agent and the mailbox it belongs to. */
export type MessageRow = Pick<
  typeof messages.$inferSelect,
  | "id"
  | "subject"
  | "fromName"
  | "fromAddress"
  | "receivedAt"
  | "agentId"
  | "direction"
  | "threadId"
  | "toJson"
  | "attachmentCount"
  | "rawKey"
> & { agentSlug: string; agentName: string; address: string };

type Selection = {
  /** Conditions beside the workspace; an undefined one is left out. */
  where: readonly (SQL | undefined)[];
  order?: SQL[];
  limit: number;
};

const columns = {
  id: messages.id,
  subject: messages.subject,
  fromName: messages.fromName,
  fromAddress: messages.fromAddress,
  receivedAt: messages.receivedAt,
  agentId: messages.agentId,
  direction: messages.direction,
  threadId: messages.threadId,
  toJson: messages.toJson,
  attachmentCount: messages.attachmentCount,
  rawKey: messages.rawKey,
  agentSlug: agents.slug,
  agentName: agents.displayName,
  address: mailboxes.address,
};

/**
 * Reads messages for the console. It always filters on the workspace, and the joins stay inside it, so an id from another
 * workspace finds nothing.
 */
export async function selectMessages(
  workspaceId: string,
  { where, order = [], limit }: Selection,
): Promise<MessageRow[]> {
  return db
    .select(columns)
    .from(messages)
    .innerJoin(
      agents,
      and(eq(agents.workspaceId, messages.workspaceId), eq(agents.id, messages.agentId)),
    )
    .innerJoin(
      mailboxes,
      and(eq(mailboxes.workspaceId, messages.workspaceId), eq(mailboxes.id, messages.mailboxId)),
    )
    .where(and(eq(messages.workspaceId, workspaceId), ...where))
    .orderBy(...order)
    .limit(limit);
}
