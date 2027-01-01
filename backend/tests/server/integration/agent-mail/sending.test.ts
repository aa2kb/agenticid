import { attachments, auditLog, messages } from "@schema";
import { expect, it as base, vi } from "vitest";
import { db, eq } from "void/db";

import { MAX_SENT_PER_AGENT_PER_DAY } from "@/server/mail/limits";

import { openOutbox } from "../../../support/mail-test";
import { storedKeys } from "../../../support/stored-files";
import { fixtures } from "./mail-fixture";
import { results } from "./mail-output";
import { call } from "./mail-request";
import { team } from "./mail-team";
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
// sending
it("sends from the agent's own address and stores the message", async ({ outbox, alpha }) => {
  const sent = await call("POST", "/v1/me/messages", {
    key: alpha.ada.key,
    body: { to: ["Someone@Example.com"], subject: "Hello", text: "Hi there" },
  });
  expect(sent.status).toBe(201);
  expect(outbox.messages).toHaveLength(1);
  expect(outbox.messages[0]).toMatchObject({
    from: { email: alpha.ada.address, name: "Agent ada" },
    subject: "Hello",
    text: "Hi there",
  });
  const delivery = results.sent.parse(sent.data);
  expect(delivery.message).toMatchObject({
    direction: "out",
    subject: "Hello",
    body: "Hi there",
    read: true,
    from: { address: alpha.ada.address },
    to: [{ address: "someone@example.com" }],
  });
  expect(delivery.rejected).toEqual([]);

  const [row] = await db.select().from(messages).where(eq(messages.id, delivery.message.id));
  expect(row).toMatchObject({
    direction: "out",
    threadId: required(row).id,
    agentId: alpha.ada.id,
  });
  const audit = await db
    .select()
    .from(auditLog)
    .where(eq(auditLog.targetId, required(row).id));
  expect(audit).toMatchObject([
    { action: "message.sent", actorType: "agent", actorId: alpha.ada.id },
  ]);
});

it("names a workspace address nobody owns instead of sending", async ({ outbox, alpha }) => {
  const partial = await call("POST", "/v1/me/messages", {
    key: alpha.ada.key,
    body: {
      to: [alpha.bob.address, "Nobody.alpha@Mail.AgenticID.cloud"],
      cc: ["ghost.beta@mail.agenticid.cloud"],
      subject: "Hi",
      text: "x",
    },
  });
  expect(partial.status).toBe(201);
  const delivered = results.sent.parse(partial.data);
  expect(delivered.rejected).toEqual([
    { address: "nobody.alpha@mail.agenticid.cloud", code: "recipient_not_available" },
    { address: "ghost.beta@mail.agenticid.cloud", code: "recipient_not_available" },
  ]);
  expect(outbox.messages).toHaveLength(1);
  expect(delivered.message.to.map((recipient) => recipient.address)).toEqual([alpha.bob.address]);

  const before = outbox.messages.length;
  const none = await call("POST", "/v1/me/messages", {
    key: alpha.ada.key,
    body: { to: ["nobody.alpha@mail.agenticid.cloud"], subject: "Hi", text: "x" },
  });
  expect(none.status).toBe(422);
  expect(none.data).toMatchObject({
    error: {
      code: "recipient_rejected",
      message: "No mailbox answers to nobody.alpha@mail.agenticid.cloud. Check the address",
    },
  });
  expect(outbox.messages).toHaveLength(before);
});

it("never lets the caller choose the From", async ({ outbox, alpha }) => {
  const refused = await call("POST", "/v1/me/messages", {
    key: alpha.ada.key,
    body: { to: ["x@example.com"], subject: "s", text: "t", from: "boss@mail.agenticid.cloud" },
  });
  expect(refused.status).toBe(400);
  expect(outbox.messages).toHaveLength(0);
});

it("refuses bad input and leaves nothing behind", async ({ outbox, alpha }) => {
  const before = (await db.select().from(messages)).length;
  const bad = [
    { to: [], subject: "s", text: "t" },
    { to: ["not-an-address"], subject: "s", text: "t" },
    { to: ["a@example.com"], subject: "line\nbreak", text: "t" },
    { to: ["a@example.com"], subject: "s", text: "" },
    { to: Array.from({ length: 21 }, (_, i) => `u${i}@example.com`), subject: "s", text: "t" },
    {
      to: ["a@example.com"],
      subject: "s",
      text: "t",
      attachments: [{ filename: "a.txt", content: "@@@not base64@@@" }],
    },
  ];
  for (const body of bad) {
    expect((await call("POST", "/v1/me/messages", { key: alpha.ada.key, body })).status).toBe(400);
  }
  expect(outbox.messages).toHaveLength(0);
  expect(await db.select().from(messages)).toHaveLength(before);
});

it("sends attachments and serves them back as opaque downloads", async ({ outbox, alpha }) => {
  const content = btoa("hello file");
  const sent = await call("POST", "/v1/me/messages", {
    key: alpha.ada.key,
    body: {
      to: ["x@example.com"],
      subject: "File",
      text: "see file",
      attachments: [{ filename: "a.txt", contentType: "text/html", content }],
    },
  });
  expect(sent.status).toBe(201);
  const delivery = results.sent.parse(sent.data);
  expect(delivery.message.files).toMatchObject([{ filename: "a.txt", sizeBytes: 10 }]);
  expect(required(outbox.messages[0]).attachments).toMatchObject([{ filename: "a.txt" }]);
  const file = await call(
    "GET",
    `/v1/me/messages/${delivery.message.id}/attachments/${required(delivery.message.files[0]).id}`,
    { key: alpha.ada.key },
  );
  expect(file.status).toBe(200);
  expect(file.response.headers.get("content-type")).toBe("application/octet-stream");
  expect(file.response.headers.get("content-disposition")).toContain("attachment");
  expect(file.response.headers.get("x-content-type-options")).toBe("nosniff");
  expect(await file.response.text()).toBe("hello file");
  const [row] = await db
    .select()
    .from(attachments)
    .where(eq(attachments.messageId, delivery.message.id));
  expect(await storedKeys()).toContain(required(row).r2Key);
});

it("stops at the daily limit", async ({ outbox }) => {
  const limited = required((await team("limited", ["zed"])).zed);
  for (let i = 0; i < MAX_SENT_PER_AGENT_PER_DAY; i++) {
    await db.insert(messages).values({
      id: `msg_old_${i}`,
      workspaceId: "ws_limited",
      agentId: limited.id,
      mailboxId: `mb_${limited.id}`,
      envelopeFrom: limited.address,
      envelopeTo: "x@example.com",
      fromAddress: limited.address,
      sizeBytes: 1,
      rawKey: `old/${i}`,
      direction: "out",
      threadId: `msg_old_${i}`,
      receivedAt: new Date(),
    });
  }
  const refused = await call("POST", "/v1/me/messages", {
    key: limited.key,
    body: { to: ["a@example.com"], subject: "s", text: "t" },
  });
  expect(refused).toMatchObject({ status: 429, data: { error: { code: "send_limit" } } });
  expect(outbox.messages).toHaveLength(0);
});
