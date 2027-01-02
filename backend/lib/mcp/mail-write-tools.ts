import { z } from "@hono/zod-openapi";

import { replyInput, sendInput } from "../api/mail-schemas";
import { requireMailSelf } from "../keys/require-mail-self";
import { markOwn } from "../mail/mark-own";
import { replyTo } from "../mail/reply-to";
import { sendMail } from "../mail/send-mail";
import { requiredId } from "./input-parts";
import { writeTool } from "./write-tool";

/** Mail reaches real people outside the workspace and cannot be taken back. */
const SENDING = { destructiveHint: true, idempotentHint: false, openWorldHint: true };

export const markMessageTool = writeTool({
  name: "mark_message",
  title: "Mark read or unread",
  description: "Marks a received message read or unread.",
  input: z.strictObject({
    id: requiredId.describe("Message id"),
    read: z.boolean().describe("true marks it read, false unread"),
  }),
  effects: { destructiveHint: false, idempotentHint: true, openWorldHint: false },
  run: async (actor, { id, read }) => {
    requireMailSelf(actor);
    return { data: { message: await markOwn(actor, id, { read }) } };
  },
});

export const sendEmailTool = writeTool({
  name: "send_email",
  title: "Send an email",
  description:
    "Sends a new email from your own address (the From is always yours). It reaches real people and cannot be undone. Up to 20 recipients, 10 files (base64) and 10 MiB of files per message, 100 messages per 24 hours.",
  input: sendInput,
  effects: SENDING,
  run: async (actor, mail) => ({ data: await sendMail(actor, mail) }),
});

export const replyToEmailTool = writeTool({
  name: "reply_to_email",
  title: "Reply to an email",
  description:
    "Answers a message in its thread. Subject, recipients and threading come from the message; with replyAll everyone on it is answered. It reaches real people and cannot be undone.",
  input: z.strictObject({
    id: requiredId.describe("Id of the message you answer"),
    ...replyInput.shape,
  }),
  effects: SENDING,
  run: async (actor, { id, ...mail }) => ({ data: await replyTo(actor, id, mail) }),
});
