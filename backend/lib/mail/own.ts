/**
 * An agent's own mail, for the agent API. Every query filters on the key's workspace and agent, so another agent's
 * id, or one of another workspace, is simply not found.
 */
import { agents, attachments, mailboxes, messages } from "@schema";
import { and, asc, desc, eq, isNull, lt, or, sql } from "void/db";

import { db } from "@/server/database";

import { notFound } from "../api/problem";
import { downloadResponse } from "../inbox/download";
import { searchText } from "../inbox/queries";
import { textOf } from "../inbox/read";
import type { Actor } from "../keys/actor";

type Row = typeof messages.$inferSelect;
type Person = { address: string; name: string };

const people = (json: string): Person[] => {
  try {
    return JSON.parse(json) as Person[];
  } catch {
    return [];
  }
};

export const toSummary = (row: Row) => ({
  id: row.id,
  threadId: row.threadId || row.id,
  direction: row.direction,
  subject: row.subject,
  from: { address: row.fromAddress, name: row.fromName },
  to: people(row.toJson),
  cc: people(row.ccJson),
  snippet: row.snippet,
  at: row.receivedAt.toISOString(),
  read: row.direction === "out" || row.readAt !== null,
  attachmentCount: row.attachmentCount,
});

const mine = (actor: Actor) =>
  and(
    eq(messages.workspaceId, actor.workspaceId),
    eq(messages.agentId, actor.readAgentId ?? actor.agentId),
  );

export async function findOwn(actor: Actor, id: string): Promise<Row> {
  const [row] = await db
    .select()
    .from(messages)
    .where(and(mine(actor), eq(messages.id, id)))
    .limit(1);
  if (!row) throw notFound();
  return row;
}

/** `<received/sent at ms>.<id>`, the last message of a page. */
const olderThan = (cursor: string) => {
  const [, at, id] = /^(\d{1,15})\.(\w{1,64})$/.exec(cursor) ?? [];
  if (!at || !id) return undefined;
  const when = new Date(Number(at));
  return or(lt(messages.receivedAt, when), and(eq(messages.receivedAt, when), lt(messages.id, id)));
};

export type OwnFilter = {
  direction?: "in" | "out" | undefined;
  thread?: string | undefined;
  unread?: boolean | undefined;
  q?: string | undefined;
  limit: number;
  cursor?: string | undefined;
};

export async function listOwn(
  actor: Actor,
  { direction, thread, unread, q, limit, cursor }: OwnFilter,
) {
  const text = searchText(q);
  const rows = await db
    .select()
    .from(messages)
    .where(
      and(
        mine(actor),
        direction ? eq(messages.direction, direction) : undefined,
        thread ? eq(messages.threadId, thread) : undefined,
        unread ? and(eq(messages.direction, "in"), isNull(messages.readAt)) : undefined,
        text
          ? or(
              ...[messages.subject, messages.fromName, messages.fromAddress].map(
                (c) => sql`strpos(lower(${c}), lower(${text})) > 0`,
              ),
            )
          : undefined,
        cursor ? olderThan(cursor) : undefined,
      ),
    )
    .orderBy(desc(messages.receivedAt), desc(messages.id))
    .limit(limit + 1);
  const page = rows.slice(0, limit);
  const last = page[page.length - 1];
  return {
    messages: page.map(toSummary),
    next: rows.length > limit && last ? `${last.receivedAt.getTime()}.${last.id}` : null,
  };
}

export async function detail(actor: Actor, row: Row) {
  const files = await db
    .select()
    .from(attachments)
    .where(and(eq(attachments.workspaceId, actor.workspaceId), eq(attachments.messageId, row.id)))
    .orderBy(asc(attachments.id));
  return {
    ...toSummary(row),
    body: await textOf(row),
    messageId: row.messageIdHeader,
    inReplyTo: row.inReplyTo,
    references: row.referencesHeader,
    files: files.map((f) => ({
      id: f.id,
      filename: f.filename || "attachment",
      contentType: f.contentType,
      sizeBytes: f.sizeBytes,
    })),
  };
}

export async function getOwn(actor: Actor, id: string) {
  return detail(actor, await findOwn(actor, id));
}

/** Marks received mail read or unread; sent mail is always read. */
export async function markOwn(actor: Actor, id: string, read: boolean) {
  const row = await findOwn(actor, id);
  if (row.direction === "in") {
    const readAt = read ? (row.readAt ?? new Date()) : null;
    await db
      .update(messages)
      .set({ readAt })
      .where(and(mine(actor), eq(messages.id, id)));
    row.readAt = readAt;
  }
  return detail(actor, row);
}

export async function attachmentOwn(
  actor: Actor,
  id: string,
  attachmentId: string,
): Promise<Response> {
  await findOwn(actor, id);
  const [file] = await db
    .select()
    .from(attachments)
    .where(
      and(
        eq(attachments.workspaceId, actor.workspaceId),
        eq(attachments.messageId, id),
        eq(attachments.id, attachmentId),
      ),
    )
    .limit(1);
  const response = file ? await downloadResponse(file.r2Key, file.filename) : null;
  if (!response) throw notFound();
  return response;
}

const THREAD_MAX_MESSAGES = 100;

export async function listThreads(
  actor: Actor,
  { limit, cursor }: { limit: number; cursor?: string | undefined },
) {
  const [, at, id] = /^(\d{1,15})\.(\w{1,64})$/.exec(cursor ?? "") ?? [];
  const last = sql<number>`max(${messages.receivedAt})`.mapWith(Number);
  const groups = await db
    .select({
      threadId: messages.threadId,
      total: sql<number>`count(*)::integer`,
      unread: sql<number>`sum(case when ${messages.direction} = 'in' and ${messages.readAt} is null then 1 else 0 end)::integer`,
      last,
    })
    .from(messages)
    .where(mine(actor))
    .groupBy(messages.threadId)
    .having(
      at && id
        ? sql`(${last} < ${Number(at)} or (${last} = ${Number(at)} and ${messages.threadId} < ${id}))`
        : undefined,
    )
    .orderBy(desc(last), desc(messages.threadId))
    .limit(limit + 1);
  const page = groups.slice(0, limit);
  const rows = await Promise.all(
    page.map(async (g) => {
      const [first] = await db
        .select()
        .from(messages)
        .where(and(mine(actor), eq(messages.threadId, g.threadId)))
        .orderBy(asc(messages.receivedAt), asc(messages.id))
        .limit(1);
      const [latest] = await db
        .select()
        .from(messages)
        .where(and(mine(actor), eq(messages.threadId, g.threadId)))
        .orderBy(desc(messages.receivedAt), desc(messages.id))
        .limit(1);
      return { g, first: first!, latest: latest! };
    }),
  );
  const tail = page[page.length - 1];
  return {
    threads: rows.map(({ g, first, latest }) => ({
      id: g.threadId,
      subject: first.subject,
      messageCount: Number(g.total),
      unreadCount: Number(g.unread ?? 0),
      lastAt: latest.receivedAt.toISOString(),
      lastSnippet: latest.snippet,
      lastFrom: { address: latest.fromAddress, name: latest.fromName },
    })),
    next: groups.length > limit && tail ? `${Number(tail.last)}.${tail.threadId}` : null,
  };
}

/** The whole conversation, oldest first, with the text of each message. */
export async function getThread(actor: Actor, threadId: string) {
  const rows = await db
    .select()
    .from(messages)
    .where(and(mine(actor), eq(messages.threadId, threadId)))
    .orderBy(asc(messages.receivedAt), asc(messages.id))
    .limit(THREAD_MAX_MESSAGES);
  if (rows.length === 0) throw notFound();
  return {
    id: threadId,
    subject: rows[0]!.subject,
    messages: await Promise.all(rows.map((r) => detail(actor, r))),
  };
}

/** The agent's own address and name, the From of everything it sends. */
export async function senderOf(actor: Actor) {
  const [row] = await db
    .select({
      address: mailboxes.address,
      name: agents.displayName,
      mailboxId: mailboxes.id,
      status: mailboxes.status,
    })
    .from(mailboxes)
    .innerJoin(
      agents,
      and(eq(agents.workspaceId, mailboxes.workspaceId), eq(agents.id, mailboxes.agentId)),
    )
    .where(and(eq(mailboxes.workspaceId, actor.workspaceId), eq(mailboxes.agentId, actor.agentId)))
    .orderBy(asc(mailboxes.createdAt))
    .limit(1);
  if (!row) throw notFound();
  return row;
}
