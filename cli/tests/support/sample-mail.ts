import type { Answers } from "./create-fake-api";
import { agent } from "./sample-agent";

const summary = {
  id: "msg_1",
  threadId: "th_1",
  direction: "in",
  subject: "Invoice 1042",
  from: { address: "bob@example.com", name: "Bob" },
  to: [{ address: agent.address, name: "" }],
  cc: [],
  snippet: "Hi",
  at: "2026-12-09T10:30:15.000Z",
  read: false,
  attachmentCount: 1,
};
const detail = {
  ...summary,
  body: "Please pay.",
  messageId: "<a@x>",
  inReplyTo: "",
  references: "",
  files: [{ id: "att_1", filename: "invoice.pdf", contentType: "application/pdf", sizeBytes: 5 }],
};
const thread = {
  id: "th_1",
  subject: "Invoice 1042",
  messageCount: 2,
  unreadCount: 1,
  lastAt: "2026-12-09T10:30:15.000Z",
  lastSnippet: "Hi",
  lastFrom: { address: "bob@example.com", name: "Bob" },
};
const sent = { ...detail, direction: "out" };

/** A mailbox with one message, one thread and one attachment. */
export const mailAnswers: Answers = {
  "GET /v1/me/messages": { body: { messages: [summary], next: "cur_2" } },
  "GET /v1/me/messages/msg_1": { body: { message: detail } },
  "GET /v1/me/threads": { body: { threads: [thread], next: null } },
  "GET /v1/me/threads/th_1": {
    body: { thread: { id: "th_1", subject: "Invoice 1042", messages: [detail] } },
  },
  "POST /v1/me/messages": { status: 201, body: { message: sent, rejected: [] } },
  "POST /v1/me/messages/msg_1/reply": {
    status: 201,
    body: { message: sent, rejected: [{ address: "x@example.com", code: "bounced" }] },
  },
  "PATCH /v1/me/messages/msg_1": { body: { message: { ...detail, read: true } } },
  "GET /v1/me/messages/msg_1/attachments/att_1": { bytes: new Uint8Array([1, 2, 3, 4, 5]) },
};
