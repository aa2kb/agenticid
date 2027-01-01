import { expect } from "vitest";
import { z } from "zod";

import type { Outbox } from "../../../support/mail-test";
import { call } from "./call";

const sentMessage = z.object({ message: z.looseObject({ id: z.string(), threadId: z.string() }) });
const mailList = z.object({ messages: z.array(z.object({ id: z.string() })) });
const threadDetail = z.object({
  thread: z.object({ messages: z.array(z.object({ subject: z.string() })) }),
});

async function checkReply(
  key: string,
  recipient: string,
  first: z.infer<typeof sentMessage>["message"],
): Promise<void> {
  const reply = await call(key, "reply_to_email", {
    id: first.id,
    text: "Following up",
  });
  expect(reply.isError).toBe(false);
  expect(reply.structuredContent).toMatchObject({
    message: {
      subject: "Re: Hello over MCP",
      threadId: first.threadId,
      to: [{ address: recipient }],
    },
  });
  const list = await call(key, "list_threads");
  expect(
    z.object({ threads: z.array(z.unknown()) }).parse(list.structuredContent).threads.length,
  ).toBeGreaterThan(0);
  const result = await call(key, "get_thread", { id: first.threadId });
  const { thread } = threadDetail.parse(result.structuredContent);
  expect(thread.messages.map((message) => message.subject)).toEqual([
    "Hello over MCP",
    "Re: Hello over MCP",
  ]);
}

/** Follow a sent message through list, read, mark, reply and thread retrieval. */
export async function checkMail(
  sender: { key: string; address: string },
  recipient: string,
  outbox: Outbox,
): Promise<void> {
  const sent = await call(sender.key, "send_email", {
    to: [recipient],
    subject: "Hello over MCP",
    text: "Hi Ben",
  });
  expect(sent.isError).toBe(false);
  expect(outbox.messages).toHaveLength(1);
  expect(outbox.messages[0]).toMatchObject({
    from: { email: sender.address },
    subject: "Hello over MCP",
  });
  const { message: first } = sentMessage.parse(sent.structuredContent);
  expect(first).toMatchObject({ direction: "out", body: "Hi Ben" });

  const listed = await call(sender.key, "list_messages", { direction: "out", q: "over mcp" });
  expect(mailList.parse(listed.structuredContent).messages.map((message) => message.id)).toContain(
    first.id,
  );
  expect(listed.content[0].text).toContain("untrusted");
  const read = await call(sender.key, "get_message", { id: first.id });
  expect(read.structuredContent).toMatchObject({ message: { body: "Hi Ben" } });
  // Sent mail is always read; marking it changes nothing.
  const marked = await call(sender.key, "mark_message", { id: first.id, read: false });
  expect(marked.structuredContent).toMatchObject({ message: { read: true } });
  await checkReply(sender.key, recipient, first);
}
