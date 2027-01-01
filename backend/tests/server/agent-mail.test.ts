/** The own-mail API (issue #21): send, reply, threads, isolation, limits and the console's key flow. */
import { agents, apiKeys, attachments, auditLog, mailboxes, messages, workspaces } from "@schema";
import { describe, expect, it as base, vi } from "vitest";
import { db, eq } from "void/db";

import { hashKey, newKeySecret, shownPrefix } from "@/server/keys/secret";
import { ingestRawMessage } from "@/server/mail/ingest";
import { MAX_SENT_PER_AGENT_PER_DAY } from "@/server/mail/limits";

import { request, TEST_ORIGIN } from "../support/app";
import { sessionToken, signIn, testEnv } from "../support/clerk";
import { openOutbox } from "../support/mail-test";
import type { Outbox } from "../support/mail-test";
import { storedKeys } from "../support/stored-files";

vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());
vi.mock("void/storage", async () => (await import("../support/storage")).voidStorageMock());
vi.mock("@clerk/backend", async (original) =>
  (await import("../support/clerk-backend")).clerkBackendMock(await original()),
);

const now = new Date();

async function team(name: string, slugs: string[]) {
  const workspaceId = `ws_${name}`;
  await db.insert(workspaces).values({
    id: workspaceId,
    slug: name,
    name,
    mailDomain: "mail.agenticid.cloud",
    createdAt: now,
  });
  const out: Record<string, { id: string; key: string; address: string }> = {};
  for (const slug of slugs) {
    const id = `ag_${name}_${slug}`;
    const key = newKeySecret();
    const address = `${slug}.${name}@mail.agenticid.cloud`;
    await db
      .insert(agents)
      .values({ id, workspaceId, slug, displayName: `Agent ${slug}`, createdAt: now });
    await db
      .insert(mailboxes)
      .values({ id: `mb_${id}`, workspaceId, agentId: id, address, createdAt: now });
    await db.insert(apiKeys).values({
      id: `key_${id}`,
      workspaceId,
      agentId: id,
      hash: await hashKey(key),
      prefix: shownPrefix(key),
      scopes: "mail:self",
      createdAt: now,
    });
    out[slug] = { id, key, address };
  }
  return out;
}

const withMail = base.extend("outbox", { auto: true }, openOutbox);
const withAlpha = withMail.extend("alpha", { scope: "file" }, () => team("alpha", ["ada", "bob"]));
const it = withAlpha.extend("beta", { scope: "file", auto: true }, () => team("beta", ["eve"]));

type Call = { key?: string | undefined; body?: unknown };
async function call(method: "GET" | "POST" | "PATCH", path: string, { key, body }: Call = {}) {
  const sent = body === undefined ? undefined : JSON.stringify(body);
  const response = await request(path, {
    method: method === "GET" ? undefined : method,
    bearer: key,
    body: sent,
    headers: sent ? { "content-type": "application/json" } : undefined,
  });
  const type = response.headers.get("content-type") ?? "";
  // The tests read whatever the API sent.
  return {
    status: response.status,
    response,
    data: (type.includes("json") ? await response.json() : null) as any,
  };
}

/** Hands the last captured message to the receiving agent's mailbox, as Email Routing would. */
async function deliverLast(outbox: Outbox, to: string) {
  const sent = outbox.messages.at(-1)!;
  const result = await ingestRawMessage(
    { from: sent.from.email, to },
    async () => sent.raw.slice().buffer,
  );
  expect(result.accepted).toBe(true);
  return sent;
}

describe("sending", () => {
  it("sends from the agent's own address and stores the message", async ({ outbox, alpha }) => {
    const sent = await call("POST", "/v1/me/messages", {
      key: alpha.ada!.key,
      body: { to: ["Someone@Example.com"], subject: "Hello", text: "Hi there" },
    });
    expect(sent.status).toBe(201);
    expect(outbox.messages).toHaveLength(1);
    expect(outbox.messages[0]).toMatchObject({
      from: { email: alpha.ada!.address, name: "Agent ada" },
      subject: "Hello",
      text: "Hi there",
    });
    expect(sent.data.message).toMatchObject({
      direction: "out",
      subject: "Hello",
      body: "Hi there",
      read: true,
      from: { address: alpha.ada!.address },
      to: [{ address: "someone@example.com" }],
    });
    expect(sent.data.rejected).toEqual([]);

    const [row] = await db.select().from(messages).where(eq(messages.id, sent.data.message.id));
    expect(row).toMatchObject({ direction: "out", threadId: row!.id, agentId: alpha.ada!.id });
    const audit = await db.select().from(auditLog).where(eq(auditLog.targetId, row!.id));
    expect(audit).toMatchObject([
      { action: "message.sent", actorType: "agent", actorId: alpha.ada!.id },
    ]);
  });

  it("names a workspace address nobody owns instead of sending", async ({ outbox, alpha }) => {
    const partial = await call("POST", "/v1/me/messages", {
      key: alpha.ada!.key,
      body: {
        to: [alpha.bob!.address, "Nobody.alpha@Mail.AgenticID.cloud"],
        cc: ["ghost.beta@mail.agenticid.cloud"],
        subject: "Hi",
        text: "x",
      },
    });
    expect(partial.status).toBe(201);
    expect(partial.data.rejected).toEqual([
      { address: "nobody.alpha@mail.agenticid.cloud", code: "recipient_not_available" },
      { address: "ghost.beta@mail.agenticid.cloud", code: "recipient_not_available" },
    ]);
    expect(outbox.messages).toHaveLength(1);
    expect(partial.data.message.to.map((p: { address: string }) => p.address)).toEqual([
      alpha.bob!.address,
    ]);

    const before = outbox.messages.length;
    const none = await call("POST", "/v1/me/messages", {
      key: alpha.ada!.key,
      body: { to: ["nobody.alpha@mail.agenticid.cloud"], subject: "Hi", text: "x" },
    });
    expect(none.status).toBe(422);
    expect(none.data.error).toMatchObject({
      code: "recipient_rejected",
      message: "No mailbox answers to nobody.alpha@mail.agenticid.cloud. Check the address",
    });
    expect(outbox.messages).toHaveLength(before);
  });

  it("never lets the caller choose the From", async ({ outbox, alpha }) => {
    const refused = await call("POST", "/v1/me/messages", {
      key: alpha.ada!.key,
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
      expect((await call("POST", "/v1/me/messages", { key: alpha.ada!.key, body })).status).toBe(
        400,
      );
    }
    expect(outbox.messages).toHaveLength(0);
    expect(await db.select().from(messages)).toHaveLength(before);
  });

  it("sends attachments and serves them back as opaque downloads", async ({ outbox, alpha }) => {
    const content = btoa("hello file");
    const sent = await call("POST", "/v1/me/messages", {
      key: alpha.ada!.key,
      body: {
        to: ["x@example.com"],
        subject: "File",
        text: "see file",
        attachments: [{ filename: "a.txt", contentType: "text/html", content }],
      },
    });
    expect(sent.status).toBe(201);
    expect(sent.data.message.files).toMatchObject([{ filename: "a.txt", sizeBytes: 10 }]);
    expect(outbox.messages[0]!.attachments).toMatchObject([{ filename: "a.txt" }]);
    const file = await call(
      "GET",
      `/v1/me/messages/${sent.data.message.id}/attachments/${sent.data.message.files[0].id}`,
      { key: alpha.ada!.key },
    );
    expect(file.status).toBe(200);
    expect(file.response.headers.get("content-type")).toBe("application/octet-stream");
    expect(file.response.headers.get("content-disposition")).toContain("attachment");
    expect(file.response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await file.response.text()).toBe("hello file");
    const [row] = await db
      .select()
      .from(attachments)
      .where(eq(attachments.messageId, sent.data.message.id));
    expect(await storedKeys()).toContain(row!.r2Key);
  });

  it("stops at the daily limit", async ({ outbox }) => {
    const limited = (await team("limited", ["zed"])).zed!;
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
});

describe("conversations", () => {
  it("keeps a message and its replies in one thread on both sides", async ({ outbox, alpha }) => {
    const first = await call("POST", "/v1/me/messages", {
      key: alpha.ada!.key,
      body: { to: [alpha.bob!.address], cc: [], subject: "Plan", text: "Shall we?" },
    });
    expect(first.status).toBe(201);
    const sentFirst = await deliverLast(outbox, alpha.bob!.address);
    // Production returns the provider's id, which is the Message-ID header of the delivered copy.
    await db
      .update(messages)
      .set({ messageIdHeader: `<${sentFirst.messageId.replaceAll(/^<|>$/g, "")}>` })
      .where(eq(messages.id, first.data.message.id));

    const inbox = await call("GET", "/v1/me/messages?direction=in", { key: alpha.bob!.key });
    expect(inbox.data.messages).toMatchObject([
      { subject: "Plan", read: false, from: { address: alpha.ada!.address } },
    ]);
    const received = inbox.data.messages[0];
    const read = await call("GET", `/v1/me/messages/${received.id}`, { key: alpha.bob!.key });
    expect(read.data.message).toMatchObject({
      body: expect.stringContaining("Shall we?"),
      to: [{ address: alpha.bob!.address }],
    });
    expect(
      (
        await call("PATCH", `/v1/me/messages/${received.id}`, {
          key: alpha.bob!.key,
          body: { read: true },
        })
      ).data.message.read,
    ).toBe(true);
    expect(
      (await call("GET", "/v1/me/messages?unread=true", { key: alpha.bob!.key })).data.messages,
    ).toHaveLength(0);

    const reply = await call("POST", `/v1/me/messages/${received.id}/reply`, {
      key: alpha.bob!.key,
      body: { text: "Yes." },
    });
    expect(reply.status).toBe(201);
    expect(reply.data.message).toMatchObject({
      subject: "Re: Plan",
      threadId: received.threadId,
      to: [{ address: alpha.ada!.address }],
    });
    expect(outbox.messages.at(-1)!.headers).toMatchObject({});
    const raw = new TextDecoder().decode(outbox.messages.at(-1)!.raw);
    expect(raw).toMatch(/In-Reply-To: <?.*>?/i);

    // The reply reaches ada and joins her own thread of "Plan".
    await deliverLast(outbox, alpha.ada!.address);
    const thread = await call("GET", `/v1/me/threads/${first.data.message.id}`, {
      key: alpha.ada!.key,
    });
    expect(thread.status).toBe(200);
    expect(
      thread.data.thread.messages.map((m: { direction: string; subject: string }) => [
        m.direction,
        m.subject,
      ]),
    ).toEqual([
      ["out", "Plan"],
      ["in", "Re: Plan"],
    ]);
    const threads = await call("GET", "/v1/me/threads", { key: alpha.ada!.key });
    expect(
      threads.data.threads.find((t: { id: string }) => t.id === first.data.message.id),
    ).toMatchObject({ messageCount: 2, unreadCount: 1, subject: "Plan" });
  });

  it("starts a new thread for mail that answers nothing known", async ({ outbox, alpha }) => {
    await call("POST", "/v1/me/messages", {
      key: alpha.ada!.key,
      body: { to: [alpha.bob!.address], subject: "Other", text: "x" },
    });
    await deliverLast(outbox, alpha.bob!.address);
    const list = await call("GET", "/v1/me/messages?direction=in&q=other", { key: alpha.bob!.key });
    expect(list.data.messages[0].threadId).toBe(list.data.messages[0].id);
  });

  it("answers everyone with replyAll, never the agent itself", async ({ outbox, alpha }) => {
    await call("POST", "/v1/me/messages", {
      key: alpha.ada!.key,
      body: { to: [alpha.bob!.address, "carol@example.com"], subject: "Group", text: "all" },
    });
    await deliverLast(outbox, alpha.bob!.address);
    const received = (
      await call("GET", "/v1/me/messages?direction=in&q=group", { key: alpha.bob!.key })
    ).data.messages[0];
    const reply = await call("POST", `/v1/me/messages/${received.id}/reply`, {
      key: alpha.bob!.key,
      body: { text: "ok", replyAll: true },
    });
    expect(reply.data.message.to.map((p: { address: string }) => p.address)).toEqual([
      alpha.ada!.address,
    ]);
    expect(reply.data.message.cc.map((p: { address: string }) => p.address)).toEqual([
      "carol@example.com",
    ]);
  });
});

describe("isolation and keys", () => {
  it("shows an agent only its own mail", async ({ alpha, beta }) => {
    const mine = (
      await call("POST", "/v1/me/messages", {
        key: alpha.ada!.key,
        body: { to: ["x@example.com"], subject: "Mine", text: "private" },
      })
    ).data.message;
    for (const other of [alpha.bob!, beta.eve!]) {
      expect((await call("GET", `/v1/me/messages/${mine.id}`, { key: other.key })).status).toBe(
        404,
      );
      expect(
        (
          await call("PATCH", `/v1/me/messages/${mine.id}`, {
            key: other.key,
            body: { read: true },
          })
        ).status,
      ).toBe(404);
      expect(
        (
          await call("POST", `/v1/me/messages/${mine.id}/reply`, {
            key: other.key,
            body: { text: "hi" },
          })
        ).status,
      ).toBe(404);
      expect(
        (await call("GET", `/v1/me/threads/${mine.threadId}`, { key: other.key })).status,
      ).toBe(404);
      expect(
        JSON.stringify((await call("GET", "/v1/me/messages", { key: other.key })).data),
      ).not.toContain("Mine");
    }
  });

  it("needs a valid key", async () => {
    for (const path of ["/v1/me/messages", "/v1/me/threads"]) {
      expect((await call("GET", path)).status).toBe(401);
    }
    expect(
      (
        await call("POST", "/v1/me/messages", {
          key: "ia_live_wrong",
          body: { to: ["a@example.com"], subject: "s", text: "t" },
        })
      ).status,
    ).toBe(401);
  });

  it("still accepts keys that start with ia_test_", async ({ alpha }) => {
    const legacy = `ia_test_${newKeySecret().slice("ia_live_".length)}`;
    await db.insert(apiKeys).values({
      id: "key_legacy",
      workspaceId: "ws_alpha",
      agentId: alpha.bob!.id,
      hash: await hashKey(legacy),
      prefix: shownPrefix(legacy),
      scopes: "mail:self",
      createdAt: now,
    });
    expect((await call("GET", "/v1/me/messages", { key: legacy })).status).toBe(200);
  });

  it("counts sent mail in the console's numbers, with received mail", async () => {
    const { homeStats } = await import("@/server/home");
    const all = await db.select().from(messages).where(eq(messages.workspaceId, "ws_alpha"));
    expect(all.some((m) => m.direction === "out")).toBe(true);
    expect((await homeStats("ws_alpha")).messageCount).toBe(all.length);
  });
});

describe("console keys", () => {
  let n = 0;
  async function admin() {
    testEnv.WORKSPACE_CREATORS = "*";
    const who = signIn(`keys${++n}@example.com`, "Ada", "Lovelace");
    const slug = `keys-team-${n}`;
    const res = await request("/api/workspaces", {
      cookie: who.token,
      method: "POST",
      body: JSON.stringify({ name: `Keys ${n}`, slug }),
      headers: { origin: TEST_ORIGIN, "content-type": "application/json" },
    });
    const { workspace } = (await res.json()) as { workspace: { id: string; orgId: string } };
    const token = (rol: string) =>
      sessionToken({
        sub: who.clerkUserId,
        email: who.email,
        first_name: "Ada",
        last_name: "Lovelace",
        o: { id: workspace.orgId, rol },
      });
    await request("/api/agents", {
      cookie: token("admin"),
      method: "POST",
      body: JSON.stringify({ firstName: "Bot", lastName: "One", slug: "bot-one" }),
      headers: { origin: TEST_ORIGIN, "content-type": "application/json" },
    });
    return { workspaceId: workspace.id, admin: token("admin"), member: token("member") };
  }
  const json = { origin: TEST_ORIGIN, "content-type": "application/json" };

  it("bootstraps Admin from a human session and can recover after demotion", async () => {
    const t = await admin();
    const path = "/api/agents/bot-one/keys";
    const edit = (cookie: string, role: string) =>
      request(path, { cookie, method: "PATCH", headers: json, body: JSON.stringify({ role }) });
    const issue = await request(path, {
      cookie: t.admin,
      method: "POST",
      headers: json,
      body: JSON.stringify({ name: "Test recovery", role: "admin" }),
    });
    expect(issue.status).toBe(201);
    const { key, apiKey } = (await issue.json()) as { key: string; apiKey: { name: string } };
    expect(apiKey.name).toBe("Test recovery");
    const inventory = await (await request("/keys", { cookie: t.admin })).text();
    expect(inventory).toContain("Test recovery");
    expect(inventory).not.toContain(key);
    expect(await (await request("/keys", { cookie: t.member })).text()).not.toContain(
      "Test recovery",
    );
    const current = async () => (await call("GET", "/v1/me", { key })).data.agent.role;
    expect(await current()).toBe("admin");
    expect((await edit(t.member, "agent")).status).toBe(403);
    expect((await edit(t.admin, "agent")).status).toBe(200);
    expect(await current()).toBe("agent");
    expect((await edit(t.admin, "admin")).status).toBe(200);
    expect(await current()).toBe("admin");
  });

  it("lets an admin issue a mail key once, use it, and revoke it", async () => {
    const t = await admin();
    const issued = await request("/api/agents/bot-one/keys", {
      cookie: t.admin,
      method: "POST",
      headers: json,
    });
    expect(issued.status).toBe(201);
    const { key, apiKey } = (await issued.json()) as {
      key: string;
      apiKey: { id: string; scopes: string[] };
    };
    expect(key).toMatch(/^ia_live_/);
    expect(apiKey.scopes).toEqual(["mail:self", "drive:self"]);
    expect(JSON.stringify(await db.select().from(apiKeys))).not.toContain(key);

    expect((await call("GET", "/v1/me/messages", { key })).status).toBe(200);
    expect((await call("GET", "/v1/me", { key })).data.scopes).toEqual(["mail:self", "drive:self"]);
    expect((await call("GET", "/v1/agents/x/keys", { key })).status).toBe(403);

    const listed = await (await request("/api/agents/bot-one/keys", { cookie: t.admin })).json();
    expect(JSON.stringify(listed)).not.toContain(key);
    expect((listed as { apiKeys: unknown[] }).apiKeys).toHaveLength(1);

    const revoked = await request(`/api/agents/bot-one/keys/${apiKey.id}`, {
      cookie: t.admin,
      method: "DELETE",
      headers: json,
    });
    expect(revoked.status).toBe(200);
    expect((await call("GET", "/v1/me/messages", { key })).status).toBe(401);
    const audit = (
      await db.select().from(auditLog).where(eq(auditLog.workspaceId, t.workspaceId))
    ).map((a) => a.action);
    expect(audit).toEqual(expect.arrayContaining(["api_key.issued", "api_key.revoked"]));
  });

  it("refuses members, other origins, unknown agents and allows more than five keys for an admin", async () => {
    const t = await admin();
    expect(
      (
        await request("/api/agents/bot-one/keys", {
          cookie: t.member,
          method: "POST",
          headers: json,
        })
      ).status,
    ).toBe(403);
    expect((await request("/api/agents/bot-one/keys", { cookie: t.member })).status).toBe(403);
    expect(
      (await request("/api/agents/bot-one/keys", { method: "POST", headers: json })).status,
    ).toBe(401);
    expect(
      (
        await request("/api/agents/bot-one/keys", {
          cookie: t.admin,
          method: "POST",
          headers: { ...json, origin: "https://evil.example" },
        })
      ).status,
    ).toBe(403);
    expect(
      (await request("/api/agents/nobody/keys", { cookie: t.admin, method: "POST", headers: json }))
        .status,
    ).toBe(404);
    for (let i = 0; i < 5; i++) {
      expect(
        (
          await request("/api/agents/bot-one/keys", {
            cookie: t.admin,
            method: "POST",
            headers: json,
          })
        ).status,
      ).toBe(201);
    }
    expect(
      (
        await request("/api/agents/bot-one/keys", {
          cookie: t.admin,
          method: "POST",
          headers: json,
        })
      ).status,
    ).toBe(201);
  });
});
