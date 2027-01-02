import { messages } from "@schema";
import { and, desc, eq } from "void/db";

import { db } from "@/server/database";

import { jsonList } from "../../json-list";
import type { Caller } from "../../teams/caller";
import type { ActivityEvent } from "./activity-event";
import { canViewEmail } from "./can-view-email";
import { holdsAdminKey } from "./holds-admin-key";
import { MAX_EVENTS } from "./max-events";

const columns = {
  id: messages.id,
  direction: messages.direction,
  subject: messages.subject,
  fromAddress: messages.fromAddress,
  fromName: messages.fromName,
  snippet: messages.snippet,
  receivedAt: messages.receivedAt,
  toJson: messages.toJson,
  ccJson: messages.ccJson,
  sizeBytes: messages.sizeBytes,
  attachmentCount: messages.attachmentCount,
  threadId: messages.threadId,
};
type Message = Pick<typeof messages.$inferSelect, keyof typeof columns>;

/** The API path of a message, when the caller's key may open it. */
function sourceOf(caller: Caller, agentId: string, messageId: string): string | null {
  const path = `/v1/me/messages/${messageId}`;
  if (caller.agentId === agentId) return path;
  return holdsAdminKey(caller) ? `${path}?agent=${agentId}` : null;
}

const detailOf = (message: Message): ActivityEvent["detail"] => ({
  from: message.fromAddress,
  fromName: message.fromName,
  subject: message.subject,
  snippet: message.snippet,
  to: jsonList(message.toJson),
  cc: jsonList(message.ccJson),
  sizeBytes: message.sizeBytes,
  attachmentCount: message.attachmentCount,
  threadId: message.threadId,
  direction: message.direction,
});

function emailEvent(message: Message, source: string | null): ActivityEvent {
  const received = message.direction === "in";
  return {
    id: `email:${message.id}`,
    type: "email",
    action: received ? "received" : "sent",
    title: `${received ? "Received" : "Sent"}: ${message.subject || "(no subject)"}`,
    at: message.receivedAt.toISOString(),
    actor: null,
    source,
    detail: detailOf(message),
  };
}

/** The email an agent received and sent, for those who may read its inbox. */
export async function emailEvents(caller: Caller, agent: { id: string }): Promise<ActivityEvent[]> {
  if (!canViewEmail(caller, agent)) return [];
  const rows = await db
    .select(columns)
    .from(messages)
    .where(and(eq(messages.workspaceId, caller.workspaceId), eq(messages.agentId, agent.id)))
    .orderBy(desc(messages.receivedAt), desc(messages.id))
    .limit(MAX_EVENTS);
  return rows.map((message) => emailEvent(message, sourceOf(caller, agent.id, message.id)));
}
