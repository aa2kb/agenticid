/**
 * An agent's own mail, for the agent API. Every query filters on the key's workspace and agent, so another agent's
 * id, or one of another workspace, is simply not found.
 */
import { messages } from "@schema";
import { and, asc, desc, eq } from "void/db";

import { db } from "@/server/database";

import { notFound } from "../api/problem";
import { attachmentDownload } from "../inbox/attachment-download";
import { messageCursor } from "../inbox/message-cursor";
import type { Actor } from "../keys/actor";
import { findOwn } from "./find-own";
import { groupThreads } from "./group-threads";
import type { ThreadPage } from "./group-threads";
import { messageDetail } from "./message-detail";
import type { MailDetail } from "./message-detail";
import { mine } from "./mine";
import { ownConditions } from "./own-conditions";
import type { OwnFilter } from "./own-conditions";
import { selectOwn } from "./select-own";
import { summarizeThread } from "./summarize-thread";
import type { ThreadSummary } from "./summarize-thread";
import { toSummary } from "./to-summary";
import type { MailSummary } from "./to-summary";

const THREAD_MAX_MESSAGES = 100;

/** A page of the agent's own mail, newest first. */
export async function listOwn(
  actor: Actor,
  filter: OwnFilter,
): Promise<{ messages: MailSummary[]; next: string | null }> {
  const { limit } = filter;
  const rows = await selectOwn(actor, {
    where: ownConditions(filter),
    order: [desc(messages.receivedAt), desc(messages.id)],
    limit: limit + 1,
  });
  const page = rows.slice(0, limit);
  const last = rows.length > limit ? page.at(-1) : undefined;
  return {
    messages: page.map((row) => toSummary(row)),
    next: last ? messageCursor.write({ at: last.receivedAt.getTime(), id: last.id }) : null,
  };
}

/** One message of the agent's own mail with its text. */
export async function getOwn(actor: Actor, id: string): Promise<MailDetail> {
  return messageDetail(actor, await findOwn(actor, id));
}

/** Marks received mail read or unread; sent mail is always read. */
export async function markOwn(actor: Actor, id: string, read: boolean): Promise<MailDetail> {
  const row = await findOwn(actor, id);
  if (row.direction === "out") return messageDetail(actor, row);
  const readAt = read ? (row.readAt ?? new Date()) : null;
  await db
    .update(messages)
    .set({ readAt })
    .where(and(mine(actor), eq(messages.id, id)));
  return messageDetail(actor, { ...row, readAt });
}

/** One file of the agent's own mail as an opaque download. */
export async function attachmentOwn(
  actor: Actor,
  id: string,
  attachmentId: string,
): Promise<Response> {
  await findOwn(actor, id);
  const response = await attachmentDownload(actor.workspaceId, id, attachmentId);
  if (!response) throw notFound();
  return response;
}

/** A page of the agent's conversations, latest first. */
export async function listThreads(
  actor: Actor,
  { limit, cursor }: ThreadPage,
): Promise<{ threads: ThreadSummary[]; next: string | null }> {
  const groups = await groupThreads(actor, { limit: limit + 1, cursor });
  const page = groups.slice(0, limit);
  const tail = groups.length > limit ? page.at(-1) : undefined;
  return {
    threads: await Promise.all(page.map(async (group) => summarizeThread(actor, group))),
    next: tail ? messageCursor.write({ at: tail.last, id: tail.threadId }) : null,
  };
}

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
