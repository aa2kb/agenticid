import "./setup";
import { messages } from "@schema";
import { beforeAll, expect, it } from "vitest";
import { db } from "void/db";
import { storage } from "void/storage";

import { request } from "../../../support/app";
import { member, inboxPage } from "./page";
import { created, seed } from "./seed";

beforeAll(async () => {
  await seed("sigma");
  await db.insert(messages).values({
    id: "msg_sigma_out",
    workspaceId: "ws_sigma",
    agentId: "ag_sigma",
    mailboxId: "mb_sigma",
    envelopeFrom: "bot-sigma.sigma@mail.agenticid.cloud",
    envelopeTo: "sender@example.com",
    fromAddress: "bot-sigma.sigma@mail.agenticid.cloud",
    fromName: "Bot sigma",
    subject: "Re: Secret sigma",
    sizeBytes: 10,
    rawKey: "sent/sigma.json",
    direction: "out",
    threadId: "msg_sigma",
    toJson: JSON.stringify([{ address: "sender@example.com", name: "The Sender" }]),
    receivedAt: new Date(created().getTime() + 60_000),
  });
  await storage.put(
    "sent/sigma.json",
    new TextEncoder().encode(JSON.stringify({ text: "We will pay on Friday." })),
  );
});

it("lists sent and received mail together, newest first", async () => {
  const { inbox } = await inboxPage("/inbox", "sigma");
  expect(inbox.messages.map((message) => [message.id, message.direction])).toEqual([
    ["msg_sigma_out", "out"],
    ["msg_sigma", "in"],
  ]);
  expect(inbox.messages[0]).toMatchObject({
    toName: "The Sender",
    toAddress: "sender@example.com",
    agent: { slug: "bot-sigma" },
  });
});

it("finds sent mail by its recipient", async () => {
  const { inbox } = await inboxPage("/inbox?q=the%20sender", "sigma");
  expect(inbox.messages.map((entry) => entry.id)).toEqual(["msg_sigma_out"]);
});

it("opens a sent message with its text, recipients and the whole conversation, and offers no raw download", async () => {
  const { inbox } = await inboxPage("/inbox?message=msg_sigma_out", "sigma");
  expect(inbox.selected).toMatchObject({
    body: "We will pay on Friday.",
    rawHref: null,
    recipients: [{ address: "sender@example.com", name: "The Sender" }],
  });
  expect(inbox.selected?.conversation.map((entry) => entry.id)).toEqual([
    "msg_sigma",
    "msg_sigma_out",
  ]);
  expect(
    (await request("/api/messages/msg_sigma_out/raw", { cookie: member("sigma") })).status,
  ).toBe(404);
  const received = (await inboxPage("/inbox?message=msg_sigma", "sigma")).inbox.selected;
  expect(received?.conversation.map((entry) => entry.id)).toEqual(["msg_sigma", "msg_sigma_out"]);
});

it("does not show another workspace's conversation", async () => {
  const { inbox } = await inboxPage("/inbox?message=msg_sigma_out", "alpha");
  expect(inbox.selected).toBeNull();
});
