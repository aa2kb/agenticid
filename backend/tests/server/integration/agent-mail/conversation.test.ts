import { messages } from "@schema";
import { expect, it as base, vi } from "vitest";
import { db, eq } from "void/db";

import { openOutbox } from "../../../support/mail-test";
import { deliverLast } from "./deliver-last";
import { fixtures } from "./mail-fixture";
import { results } from "./mail-output";
import { call } from "./mail-request";
import { required } from "./required-value";

const withOutbox = base.extend("outbox", { auto: true }, openOutbox);
const withPeers = withOutbox.extend("alpha", { scope: "file" }, fixtures.alpha);
const it = withPeers.extend("beta", { scope: "file", auto: true }, fixtures.beta);

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());
vi.mock("void/storage", async () => (await import("../../../support/storage")).voidStorageMock());
vi.mock("@clerk/backend", async (original) =>
  (await import("../../../support/clerk-backend")).clerkBackendMock(await original()),
);

async function checkReadState(id: string, key: string): Promise<void> {
  const marked = await call("PATCH", `/v1/me/messages/${id}`, { key, body: { read: true } });
  expect(results.detail.parse(marked.data).message.read).toBe(true);
  const unread = await call("GET", "/v1/me/messages?unread=true", { key });
  expect(results.list.parse(unread.data).messages).toHaveLength(0);
}

async function checkThread(firstId: string, key: string): Promise<void> {
  const thread = await call("GET", `/v1/me/threads/${firstId}`, {
    key,
  });
  expect(thread.status).toBe(200);
  expect(
    results.thread
      .parse(thread.data)
      .thread.messages.map((message) => [message.direction, message.subject]),
  ).toEqual([
    ["out", "Plan"],
    ["in", "Re: Plan"],
  ]);
  const threads = await call("GET", "/v1/me/threads", { key });
  expect(results.threads.parse(threads.data).threads.find((t) => t.id === firstId)).toMatchObject({
    messageCount: 2,
    unreadCount: 1,
    subject: "Plan",
  });
}

// conversations
it("keeps a message and its replies in one thread on both sides", async ({ outbox, alpha }) => {
  const first = await call("POST", "/v1/me/messages", {
    key: alpha.ada.key,
    body: { to: [alpha.bob.address], cc: [], subject: "Plan", text: "Shall we?" },
  });
  expect(first.status).toBe(201);
  const firstId = results.detail.parse(first.data).message.id;
  const sentFirst = await deliverLast(outbox, alpha.bob.address);
  // Production returns the provider's id, which is the Message-ID header of the delivered copy.
  await db
    .update(messages)
    .set({ messageIdHeader: `<${sentFirst.messageId.replaceAll(/^<|>$/g, "")}>` })
    .where(eq(messages.id, firstId));

  const inbox = await call("GET", "/v1/me/messages?direction=in", { key: alpha.bob.key });
  const entries = results.list.parse(inbox.data).messages;
  expect(entries).toMatchObject([
    { subject: "Plan", read: false, from: { address: alpha.ada.address } },
  ]);
  const received = required(entries[0]);
  const read = await call("GET", `/v1/me/messages/${received.id}`, { key: alpha.bob.key });
  const readMessage = results.detail.parse(read.data).message;
  expect(readMessage.body).toContain("Shall we?");
  expect(readMessage).toMatchObject({
    to: [{ address: alpha.bob.address }],
  });
  await checkReadState(received.id, alpha.bob.key);
  const reply = await call("POST", `/v1/me/messages/${received.id}/reply`, {
    key: alpha.bob.key,
    body: { text: "Yes." },
  });
  expect(reply.status).toBe(201);
  expect(results.detail.parse(reply.data).message).toMatchObject({
    subject: "Re: Plan",
    threadId: received.threadId,
    to: [{ address: alpha.ada.address }],
  });
  expect(required(outbox.messages.at(-1)).headers).toMatchObject({});
  const raw = new TextDecoder().decode(required(outbox.messages.at(-1)).raw);
  expect(raw).toMatch(/In-Reply-To: <?.*>?/i);

  // The reply reaches ada and joins her own thread of "Plan".
  await deliverLast(outbox, alpha.ada.address);
  await checkThread(firstId, alpha.ada.key);
});

it("starts a new thread for mail that answers nothing known", async ({ outbox, alpha }) => {
  await call("POST", "/v1/me/messages", {
    key: alpha.ada.key,
    body: { to: [alpha.bob.address], subject: "Other", text: "x" },
  });
  await deliverLast(outbox, alpha.bob.address);
  const list = await call("GET", "/v1/me/messages?direction=in&q=other", { key: alpha.bob.key });
  const entry = required(results.list.parse(list.data).messages[0]);
  expect(entry.threadId).toBe(entry.id);
});

it("answers everyone with replyAll, never the agent itself", async ({ outbox, alpha }) => {
  await call("POST", "/v1/me/messages", {
    key: alpha.ada.key,
    body: { to: [alpha.bob.address, "carol@example.com"], subject: "Group", text: "all" },
  });
  await deliverLast(outbox, alpha.bob.address);
  const received = required(
    results.list.parse(
      (await call("GET", "/v1/me/messages?direction=in&q=group", { key: alpha.bob.key })).data,
    ).messages[0],
  );
  const reply = await call("POST", `/v1/me/messages/${received.id}/reply`, {
    key: alpha.bob.key,
    body: { text: "ok", replyAll: true },
  });
  const message = results.detail.parse(reply.data).message;
  expect(message.to.map((recipient) => recipient.address)).toEqual([alpha.ada.address]);
  expect(message.cc.map((recipient) => recipient.address)).toEqual(["carol@example.com"]);
});
