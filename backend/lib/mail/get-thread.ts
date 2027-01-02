import { messages } from "@schema";
import { asc, eq } from "void/db";

import { notFound } from "../api/not-found";
import type { Actor } from "../keys/actor";
import { messageDetail } from "./message-detail";
import type { MailDetail } from "./message-detail";
import { selectOwn } from "./select-own";

const THREAD_MAX_MESSAGES = 100;

/** The whole conversation, oldest first, with the text of each message. */
export async function getThread(
  actor: Actor,
  threadId: string,
): Promise<{ id: string; subject: string; messages: MailDetail[] }> {
  const rows = await selectOwn(actor, {
    where: [eq(messages.threadId, threadId)],
    order: [asc(messages.receivedAt), asc(messages.id)],
    limit: THREAD_MAX_MESSAGES,
  });
  const [first] = rows;
  if (!first) throw notFound();
  return {
    id: threadId,
    subject: first.subject,
    messages: await Promise.all(rows.map(async (row) => messageDetail(actor, row))),
  };
}
