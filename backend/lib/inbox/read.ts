/** One message for the reading pane: its row, the text of the stored mail and its files. */
import PostalMime from "postal-mime";
import { storage } from "void/storage";

import type { MessageDetail } from "@/lib/console/types";

import { logFailure } from "../log-failure";
import { htmlToText } from "../mail/html-text";
import {
  findMessage,
  listAttachments,
  listConversation,
  recipientsOf,
  toInboxMessage,
} from "./queries";
import type { MessageRow } from "./queries";

export const MAX_BODY_CHARS = 100_000;

/** Plain text of a stored message: its text part, or the words of its HTML part. Never the HTML itself. */
export async function bodyText(rawKey: string): Promise<string> {
  const object = await storage.get(rawKey);
  if (!object) return "";
  try {
    const mail = await PostalMime.parse(await object.arrayBuffer());
    const text = mail.text?.trim() || (await htmlToText(mail.html ?? ""));
    return text.slice(0, MAX_BODY_CHARS);
  } catch (error) {
    logFailure("A received message could not be read")(error);
    return "";
  }
}

/** The text of a stored message, sent or received: a sent one is a JSON record. Never HTML. */
export async function textOf(row: Pick<MessageRow, "direction" | "rawKey">): Promise<string> {
  if (row.direction === "in") return bodyText(row.rawKey);
  const object = await storage.get(row.rawKey);
  if (!object) return "";
  try {
    const record = JSON.parse(new TextDecoder().decode(await object.arrayBuffer())) as {
      text?: string;
      html?: string;
    };
    return (record.text?.trim() || (await htmlToText(record.html ?? ""))).slice(0, MAX_BODY_CHARS);
  } catch (error) {
    logFailure("A sent message could not be read")(error);
    return "";
  }
}

export async function readMessage(
  workspaceId: string,
  messageId: string,
): Promise<MessageDetail | null> {
  const row = await findMessage(workspaceId, messageId);
  if (!row) return null;
  const [files, conversation, body] = await Promise.all([
    listAttachments(workspaceId, row.id),
    listConversation(workspaceId, row),
    textOf(row),
  ]);
  const base = `/api/messages/${row.id}` as const;
  return {
    ...toInboxMessage(row),
    body,
    recipients: recipientsOf(row),
    conversation: conversation.length > 1 ? conversation : [],
    files: files.map((f) => ({
      id: f.id,
      filename: f.filename || "attachment",
      sizeBytes: f.sizeBytes,
      href: `${base}/attachments/${f.id}`,
    })),
    // A sent message is stored as a record, not as mail you could open elsewhere.
    rawHref: row.direction === "in" ? `${base}/raw` : null,
  };
}
