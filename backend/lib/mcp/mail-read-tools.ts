import { z } from "@hono/zod-openapi";

import { requireMailSelf } from "../keys/require-mail-self";
import { getOwn } from "../mail/get-own";
import { getThread } from "../mail/get-thread";
import { listOwn } from "../mail/list-own";
import { listThreads } from "../mail/list-threads";
import { optionalId, pageCursor, pageLimit, READ_TARGET, requiredId } from "./input-parts";
import { readAttachment } from "./read-attachment";
import { readTool } from "./read-tool";
import { UNTRUSTED } from "./untrusted";

const PAGE_DEFAULT = 25;
const SEARCH_MAX = 100;

export const listMessagesTool = readTool({
  name: "list_messages",
  title: "List messages",
  description: `Your mail, newest first, without bodies (use get_message for the text). Filter by direction, thread, unread or a search text. ${UNTRUSTED}`,
  input: z.strictObject({
    direction: z
      .enum(["in", "out"])
      .optional()
      .describe("`in` for received mail, `out` for mail you sent. Leave out for both"),
    thread: optionalId.describe("Only messages of this thread id"),
    unread: z.boolean().optional().describe("true: only received mail you have not read yet"),
    q: z.string().max(SEARCH_MAX).optional().describe("Subject or sender contains this text"),
    limit: pageLimit.default(PAGE_DEFAULT).describe("How many messages, newest first"),
    cursor: pageCursor,
    ...READ_TARGET,
  }),
  run: async (actor, input) => {
    requireMailSelf(actor);
    return { data: await listOwn(actor, input), untrusted: true };
  },
});

export const getMessageTool = readTool({
  name: "get_message",
  title: "Read a message",
  description: `One message with its plain text body, recipients, thread id and file list. HTML is never returned. ${UNTRUSTED}`,
  input: z.strictObject({ id: requiredId.describe("Message id"), ...READ_TARGET }),
  run: async (actor, { id }) => {
    requireMailSelf(actor);
    return { data: { message: await getOwn(actor, id) }, untrusted: true };
  },
});

export const listThreadsTool = readTool({
  name: "list_threads",
  title: "List conversations",
  description: `Your conversations, latest first, with message and unread counts. ${UNTRUSTED}`,
  input: z.strictObject({
    limit: pageLimit.default(PAGE_DEFAULT).describe("How many, latest first"),
    cursor: pageCursor,
    ...READ_TARGET,
  }),
  run: async (actor, page) => {
    requireMailSelf(actor);
    return { data: await listThreads(actor, page), untrusted: true };
  },
});

export const getThreadTool = readTool({
  name: "get_thread",
  title: "Read a conversation",
  description: `One conversation, oldest message first, with the text of each message. ${UNTRUSTED}`,
  input: z.strictObject({ id: requiredId.describe("Thread id"), ...READ_TARGET }),
  run: async (actor, { id }) => {
    requireMailSelf(actor);
    return { data: { thread: await getThread(actor, id) }, untrusted: true };
  },
});

export const getAttachmentTool = readTool({
  name: "get_attachment",
  title: "Read an attachment",
  description: `One file of a message. Text files up to 100 KB come back as text, other files as base64 up to 1 MB. ${UNTRUSTED}`,
  input: z.strictObject({
    id: requiredId.describe("Message id"),
    attachmentId: requiredId.describe("File id from the message's `files`"),
    ...READ_TARGET,
  }),
  run: async (actor, { attachmentId, id }) => {
    requireMailSelf(actor);
    return { data: await readAttachment(actor, id, attachmentId), untrusted: true };
  },
});
