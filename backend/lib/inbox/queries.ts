import { agents, attachments, mailboxes, messages } from "@schema";
import { and, asc, count, desc, eq, lt, or, sql } from "void/db";

import type { AgentEntry, InboxMessage, MessagePage } from "@/lib/console/types";
import { db } from "@/server/database";
/**
 * Reads for the console. Every query takes the workspace id and filters on it, and joins stay inside the
 * workspace, so an id from another workspace finds nothing.
 */
import { avatarColumn } from "@/server/workspace/sharing";

import { jsonList } from "../json-list";

export const PAGE_SIZE = 25;
export const MAX_QUERY_CHARS = 100;

export async function listAgents(workspaceId: string): Promise<AgentEntry[]> {
  const [rows, counts] = await Promise.all([
    db
      .select({
        id: agents.id,
        slug: agents.slug,
        avatar: avatarColumn,
        name: agents.displayName,
        title: agents.title,
        team: agents.team,
        managerId: agents.managerId,
        status: agents.status,
        address: sql<string>`case when ${mailboxes.status} = 'active' then ${mailboxes.address} else '' end`,
      })
      .from(agents)
      .innerJoin(
        mailboxes,
        and(eq(mailboxes.workspaceId, agents.workspaceId), eq(mailboxes.agentId, agents.id)),
      )
      .where(eq(agents.workspaceId, workspaceId))
      .orderBy(asc(agents.displayName), asc(mailboxes.createdAt)),
    db
      .select({ agentId: messages.agentId, total: count() })
      .from(messages)
      .where(eq(messages.workspaceId, workspaceId))
      .groupBy(messages.agentId),
  ]);
  const totals = new Map(counts.map((c) => [c.agentId, c.total]));
  // One entry per agent, with its first mailbox.
  const first = new Map(rows.toReversed().map((r) => [r.id, r]));
  const managerOf = (id: string | null) => {
    if (!id) return null;
    const manager = first.get(id);
    return manager
      ? { slug: manager.slug, name: manager.name }
      : { slug: null, name: "Unknown manager" };
  };
  return rows
    .filter((r) => first.get(r.id) === r)
    .map(({ id, managerId, ...agent }) => ({
      ...agent,
      manager: managerOf(managerId),
      messageCount: totals.get(id) ?? 0,
    }));
}

const summary = {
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

const selectMessages = () =>
  db
    .select(summary)
    .from(messages)
    .innerJoin(
      agents,
      and(eq(agents.workspaceId, messages.workspaceId), eq(agents.id, messages.agentId)),
    )
    .innerJoin(
      mailboxes,
      and(eq(mailboxes.workspaceId, messages.workspaceId), eq(mailboxes.id, messages.mailboxId)),
    );

export type MessageRow = Awaited<ReturnType<typeof selectMessages>>[number];

const isPerson = (value: unknown): value is { address: string; name?: string | null } =>
  typeof value === "object" &&
  value !== null &&
  "address" in value &&
  typeof value.address === "string";

export const recipientsOf = (row: Pick<MessageRow, "toJson">) =>
  jsonList(row.toJson)
    .filter((p) => isPerson(p))
    .map((p) => ({ address: p.address, name: p.name ?? "" }));

export function toInboxMessage(row: MessageRow): InboxMessage {
  const first = recipientsOf(row)[0];
  return {
    direction: row.direction,
    threadId: row.threadId || row.id,
    toName: first?.name ?? "",
    toAddress: first?.address ?? "",
    id: row.id,
    subject: row.subject,
    fromName: row.fromName,
    fromAddress: row.fromAddress,
    agent: { slug: row.agentSlug, name: row.agentName, address: row.address },
    receivedAt: row.receivedAt.getTime(),
    attachmentCount: row.attachmentCount,
  };
}

/** The search text as it is used: trimmed and capped. */
export const searchText = (q: string | undefined) => (q ?? "").trim().slice(0, MAX_QUERY_CHARS);

/**
 * "Subject or sender contains". instr, not LIKE: D1 limits LIKE patterns to 50 bytes, and there are no wildcards to
 * escape. Letter case is ignored for ASCII only.
 */
const matches = (q: string) =>
  or(
    ...[messages.subject, messages.fromName, messages.fromAddress, messages.toJson].map(
      (column) => sql`strpos(lower(${column}), lower(${q})) > 0`,
    ),
  );

/** The cursor of the next page is the last message shown: `<received_at ms>.<id>`. */
const cursorOf = (m: InboxMessage): string => `${m.receivedAt}.${m.id}`;

function olderThan(cursor: string) {
  const [, at, id] = /^(\d{1,15})\.(\w{1,64})$/.exec(cursor) ?? [];
  if (!at || !id) return undefined;
  const receivedAt = new Date(Number(at));
  return or(
    lt(messages.receivedAt, receivedAt),
    and(eq(messages.receivedAt, receivedAt), lt(messages.id, id)),
  );
}

export type MessageFilter = {
  agentSlug?: string | null | undefined;
  q?: string | undefined;
  before?: string | undefined;
};

/** A page of the workspace's mail, newest first, optionally of one agent, matching a search, and after a cursor. */
export async function listMessages(
  workspaceId: string,
  { agentSlug, q, before }: MessageFilter = {},
): Promise<MessagePage> {
  const text = searchText(q);
  const rows = await selectMessages()
    .where(
      and(
        eq(messages.workspaceId, workspaceId),
        agentSlug ? eq(agents.slug, agentSlug) : undefined,
        text ? matches(text) : undefined,
        before ? olderThan(before) : undefined,
      ),
    )
    .orderBy(desc(messages.receivedAt), desc(messages.id))
    .limit(PAGE_SIZE + 1);
  const page = rows.slice(0, PAGE_SIZE).map(toInboxMessage);
  return {
    messages: page,
    next: rows.length > PAGE_SIZE ? cursorOf(page[page.length - 1]!) : null,
  };
}

export async function findMessage(
  workspaceId: string,
  messageId: string,
): Promise<MessageRow | null> {
  const rows = await selectMessages()
    .where(and(eq(messages.workspaceId, workspaceId), eq(messages.id, messageId)))
    .limit(1);
  return rows[0] ?? null;
}

export const CONVERSATION_MAX = 50;

/** The messages of one conversation, oldest first, received and sent together. */
export async function listConversation(
  workspaceId: string,
  row: MessageRow,
): Promise<InboxMessage[]> {
  const thread = row.threadId || row.id;
  const rows = await selectMessages()
    .where(
      and(
        eq(messages.workspaceId, workspaceId),
        eq(messages.agentId, row.agentId),
        or(eq(messages.threadId, thread), eq(messages.id, thread)),
      ),
    )
    .orderBy(asc(messages.receivedAt), asc(messages.id))
    .limit(CONVERSATION_MAX);
  return rows.map(toInboxMessage);
}

export function listAttachments(workspaceId: string, messageId: string) {
  return db
    .select()
    .from(attachments)
    .where(and(eq(attachments.workspaceId, workspaceId), eq(attachments.messageId, messageId)))
    .orderBy(asc(attachments.id));
}

export async function findAttachment(workspaceId: string, messageId: string, attachmentId: string) {
  const rows = await db
    .select()
    .from(attachments)
    .where(
      and(
        eq(attachments.workspaceId, workspaceId),
        eq(attachments.messageId, messageId),
        eq(attachments.id, attachmentId),
      ),
    )
    .limit(1);
  return rows[0] ?? null;
}
