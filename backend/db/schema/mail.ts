/** Mailboxes, messages and attachments. */
import {
  bigint,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import { agents } from "./agents.ts";
import { epoch } from "./epoch.ts";

/** The address lookup for inbound mail: address → workspace, agent. */
export const mailboxes = pgTable(
  "mailboxes",
  {
    id: text("id").primaryKey(), // mb_…
    workspaceId: text("workspace_id").notNull(),
    agentId: text("agent_id").notNull(),
    address: text("address").notNull().unique(), // lower-case
    status: text("status", { enum: ["active", "disabled", "pending"] })
      .notNull()
      .default("active"),
    createdAt: epoch("created_at").notNull(),
  },
  (t) => [
    uniqueIndex("mailboxes_workspace_id").on(t.workspaceId, t.id),
    foreignKey({
      columns: [t.workspaceId, t.agentId],
      foreignColumns: [agents.workspaceId, agents.id],
    }),
  ],
);

/** Metadata of a received mail; the raw message is in R2 under raw_key. */
export const messages = pgTable(
  "messages",
  {
    id: text("id").primaryKey(), // msg_…
    workspaceId: text("workspace_id").notNull(),
    agentId: text("agent_id").notNull(),
    mailboxId: text("mailbox_id").notNull(),
    envelopeFrom: text("envelope_from").notNull(),
    envelopeTo: text("envelope_to").notNull(),
    fromAddress: text("from_address").notNull(),
    fromName: text("from_name").notNull().default(""),
    subject: text("subject").notNull().default(""),
    snippet: text("snippet").notNull().default(""),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    rawKey: text("raw_key").notNull().unique(),
    messageIdHeader: text("message_id_header").notNull().default(""),
    inReplyTo: text("in_reply_to").notNull().default(""),
    authResults: text("auth_results").notNull().default(""),
    attachmentCount: integer("attachment_count").notNull().default(0),
    // `in` is received mail; `out` is mail the agent sent through the API (received_at is then the send time).
    direction: text("direction", { enum: ["in", "out"] })
      .notNull()
      .default("in"),
    threadId: text("thread_id").notNull().default(""), // the id of the first message of the conversation
    toJson: text("to_json").notNull().default("[]"), // [{ address, name }]
    ccJson: text("cc_json").notNull().default("[]"),
    referencesHeader: text("references_header").notNull().default(""),
    providerMessageId: text("provider_message_id").notNull().default(""), // ids the sender's provider returned, space-separated
    receivedAt: epoch("received_at").notNull(),
    readAt: epoch("read_at"),
  },
  (t) => [
    uniqueIndex("messages_workspace_id").on(t.workspaceId, t.id),
    index("messages_workspace_agent_received").on(t.workspaceId, t.agentId, t.receivedAt),
    index("messages_workspace_agent_thread").on(t.workspaceId, t.agentId, t.threadId),
    foreignKey({
      columns: [t.workspaceId, t.agentId],
      foreignColumns: [agents.workspaceId, agents.id],
    }),
    foreignKey({
      columns: [t.workspaceId, t.mailboxId],
      foreignColumns: [mailboxes.workspaceId, mailboxes.id],
    }),
  ],
);

export const attachments = pgTable(
  "attachments",
  {
    id: text("id").primaryKey(), // att_…
    workspaceId: text("workspace_id").notNull(),
    messageId: text("message_id").notNull(),
    filename: text("filename").notNull().default(""),
    contentType: text("content_type").notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    r2Key: text("r2_key").notNull().unique(),
  },
  (t) => [
    index("attachments_workspace_message").on(t.workspaceId, t.messageId),
    foreignKey({
      columns: [t.workspaceId, t.messageId],
      foreignColumns: [messages.workspaceId, messages.id],
    }),
  ],
);
