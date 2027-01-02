/** The MCP server (issue #22): handshake, tools, errors and isolation, over the same services as the REST API. */
import { agents, apiKeys, mailboxes, workspaces } from "@schema";
import { describe, expect, it as base, vi } from "vitest";
import { db } from "void/db";
import { z } from "zod";

import { hashKey } from "@/server/keys/hash-key";
import { newKeySecret } from "@/server/keys/new-key-secret";
import { shownPrefix } from "@/server/keys/shown-prefix";

import { request } from "../../../support/app";
import { openOutbox } from "../../../support/mail-test";
import { call } from "./call";
import { checkAttachments } from "./check-attachments";
import { checkErrors } from "./check-errors";
import { checkItems } from "./check-items";
import { checkMail } from "./check-mail";
import { checkProtocol } from "./check-protocol";
import { rpc } from "./rpc";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());
vi.mock("void/storage", async () => (await import("../../../support/storage")).voidStorageMock());
vi.mock("@clerk/backend", async (original) =>
  (await import("../../../support/clerk-backend")).clerkBackendMock(await original()),
);

type Who = { id: string; key: string; address: string };

async function seedPeople(): Promise<{ ann: Who; ben: Who }> {
  const now = new Date();
  await db.insert(workspaces).values({
    id: "ws_mcp",
    slug: "mcp",
    name: "mcp",
    mailDomain: "mail.agenticid.cloud",
    createdAt: now,
  });
  return { ann: await seedAgent("ann", now), ben: await seedAgent("ben", now) };
}

async function seedAgent(slug: string, now: Date): Promise<Who> {
  const id = `ag_mcp_${slug}`;
  const key = newKeySecret();
  const address = `${slug}.mcp@mail.agenticid.cloud`;
  await db
    .insert(agents)
    .values({ id, workspaceId: "ws_mcp", slug, displayName: `Agent ${slug}`, createdAt: now });
  await db
    .insert(mailboxes)
    .values({ id: `mb_${id}`, workspaceId: "ws_mcp", agentId: id, address, createdAt: now });
  await db.insert(apiKeys).values({
    id: `key_${id}`,
    workspaceId: "ws_mcp",
    agentId: id,
    hash: await hashKey(key),
    prefix: shownPrefix(key),
    scopes: "mail:self",
    createdAt: now,
  });
  return { id, key, address };
}

const withMail = base.extend("outbox", { auto: true }, openOutbox);
const it = withMail.extend("who", { scope: "file" }, seedPeople);

const answers = z.array(z.object({ id: z.number() }));
const privateMessage = z.object({ message: z.object({ id: z.string(), threadId: z.string() }) });

describe("protocol", () => {
  it("answers the handshake and lists the tools with schemas and hints", async ({ who }) => {
    expect.hasAssertions();
    await checkProtocol(who.ann.key);
  });

  it("refuses a missing key, other methods, bad JSON and unknown methods", async ({ who }) => {
    const list = { jsonrpc: "2.0", id: 1, method: "tools/list" };
    expect((await rpc(undefined, list)).status).toBe(401);
    expect((await rpc("ia_live_nope", list)).status).toBe(401);
    expect((await request("/mcp")).status).toBe(405);
    const bad = await request("/mcp", {
      method: "POST",
      bearer: who.ann.key,
      body: "{not json",
      headers: { "content-type": "application/json" },
    });
    expect(await bad.json()).toMatchObject({ error: { code: -32_700 } });
    const unknown = await rpc(who.ann.key, { jsonrpc: "2.0", id: 1, method: "nope" });
    expect(unknown.body).toMatchObject({ error: { code: -32_601 } });
    expect((await rpc(who.ann.key, { hello: "world" })).body).toMatchObject({
      error: { code: -32_600 },
    });
    expect((await rpc(who.ann.key, [])).body).toMatchObject({ error: { code: -32_600 } });
  });

  it("answers a batch with one answer per request and skips notifications", async ({ who }) => {
    const out = await rpc(who.ann.key, [
      { jsonrpc: "2.0", id: 1, method: "ping" },
      { jsonrpc: "2.0", method: "notifications/initialized" },
      { jsonrpc: "2.0", id: 2, method: "tools/list" },
    ]);
    expect(
      answers
        .parse(out.body)
        .map((answer) => answer.id)
        .toSorted((left, right) => left - right),
    ).toEqual([1, 2]);
  });
});

async function checkIsolation(key: string, peerKey: string): Promise<void> {
  const sent = await call(key, "send_email", {
    to: ["x@example.com"],
    subject: "Private",
    text: "secret",
  });
  const { message: mine } = privateMessage.parse(sent.structuredContent);
  for (const [tool, args] of [
    ["get_message", { id: mine.id }],
    ["mark_message", { id: mine.id, read: true }],
  ] as const) {
    const denied = await call(peerKey, tool, args);
    expect(denied.isError).toBe(true);
    expect(JSON.parse(denied.content[0].text)).toMatchObject({ error: { code: "not_found" } });
  }
  expect((await call(peerKey, "reply_to_email", { id: mine.id, text: "hi" })).isError).toBe(true);
  expect((await call(peerKey, "get_thread", { id: mine.threadId })).isError).toBe(true);
  const list = await call(peerKey, "list_messages");
  expect(JSON.stringify(list.structuredContent)).not.toContain("Private");
}

describe("tools", () => {
  it("whoami names the agent and its scopes", async ({ who }) => {
    const result = await call(who.ann.key, "whoami");
    expect(result.structuredContent).toMatchObject({
      agent: { slug: "ann", address: who.ann.address },
      scopes: ["mail:self"],
    });
    expect(result.isError).toBe(false);
  });

  it("sends, reads, replies and threads through the API's services", async ({ outbox, who }) => {
    expect.hasAssertions();
    await checkMail(who.ann, who.ben.address, outbox);
  });

  it("returns a file as text or base64, and never beyond its limits", async ({ who }) => {
    expect.hasAssertions();
    await checkAttachments(who.ann.key, who.ben.address);
  });

  it("opens items and handles comments through the API's services", async ({ who }) => {
    expect.hasAssertions();
    await checkItems(who.ann.key, `calendar/${who.ann.id}`, who.ben.key);
  });

  it("reports errors as tool results with the API's code and message", async ({ outbox, who }) => {
    expect.hasAssertions();
    await checkErrors(who.ann.key, outbox);
  });

  it("keeps one agent's mail from another agent", async ({ who }) => {
    expect.hasAssertions();
    await checkIsolation(who.ann.key, who.ben.key);
  });
});
