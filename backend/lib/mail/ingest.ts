import { messages } from "@schema";
import { and, count, eq, gte } from "void/db";

import { readOnly } from "@/server/cutover";
import { db } from "@/server/database";

import { deferMail } from "./defer-mail";
import { MAX_MESSAGES_PER_MAILBOX_PER_DAY } from "./limits";
import { parseMail } from "./parse";
import { findRecipient } from "./recipients";
import type { Recipient } from "./recipients";
import { storeMail } from "./store-mail";
import type { Envelope } from "./store-mail";

export type Ingested =
  | { accepted: true; messageId: string }
  | { accepted: false; reason: "unknown_recipient" | "mailbox_full" };

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * An agent has one mailbox, so its messages are the mailbox's (this uses messages_workspace_agent_received).
 * Mails arriving at the same moment can pass the limit by a few.
 */
async function isMailboxFull({ workspaceId, agentId }: Recipient): Promise<boolean> {
  const since = new Date(Date.now() - DAY_MS);
  const [row] = await db
    .select({ total: count() })
    .from(messages)
    .where(
      and(
        eq(messages.workspaceId, workspaceId),
        eq(messages.agentId, agentId),
        gte(messages.receivedAt, since),
      ),
    );
  return (row?.total ?? 0) >= MAX_MESSAGES_PER_MAILBOX_PER_DAY;
}

/**
 * The single entry point for incoming mail, whatever brought it. It takes the envelope and the raw bytes, and routes by the
 * envelope recipient only, never by the To or any other header. `raw` is read only after the recipient is accepted and its
 * mailbox has room.
 */
export async function ingestRawMessage(
  { from, to }: Envelope,
  raw: () => Promise<ArrayBuffer>,
): Promise<Ingested> {
  const envelope = { from: from.toLowerCase(), to: to.toLowerCase() };
  const recipient = await findRecipient(envelope.to);
  if (!recipient) return { accepted: false, reason: "unknown_recipient" };
  if (readOnly()) {
    return { accepted: true, messageId: await deferMail(recipient, envelope, await raw()) };
  }
  if (await isMailboxFull(recipient)) return { accepted: false, reason: "mailbox_full" };
  const bytes = await raw();
  const mail = await parseMail(bytes);
  return { accepted: true, messageId: await storeMail({ recipient, envelope, raw: bytes, mail }) };
}
