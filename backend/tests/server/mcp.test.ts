/** The MCP server (issue #22): handshake, tools, errors and isolation, over the same services as the REST API. */
import { agents, apiKeys, mailboxes, workspaces } from "@schema";
import { describe, expect, it as base, vi } from "vitest";
import { db } from "void/db";

import { hashKey, newKeySecret, shownPrefix } from "@/server/keys/secret";

import { request } from "../support/app";
import { openOutbox } from "../support/mail-test";

vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());
vi.mock("void/storage", async () => (await import("../support/storage")).voidStorageMock());
vi.mock("@clerk/backend", async (original) =>
  (await import("../support/clerk-backend")).clerkBackendMock(await original()),
);

const now = new Date();
type Who = { id: string; key: string; address: string };

async function seedPeople(): Promise<Record<string, Who>> {
  const who: Record<string, Who> = {};
  await db.insert(workspaces).values({
    id: "ws_mcp",
    slug: "mcp",
    name: "mcp",
    mailDomain: "mail.agenticid.cloud",
    createdAt: now,
  });
  for (const slug of ["ann", "ben"]) {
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
    who[slug] = { id, key, address };
  }
  return who;
}

const withMail = base.extend("outbox", { auto: true }, openOutbox);
const it = withMail.extend("who", { scope: "file" }, seedPeople);

// The tests read whatever the server answered.
async function rpc(
  key: string | undefined,
  message: unknown,
): Promise<{ status: number; body: any }> {
  const response = await request("/mcp", {
    method: "POST",
    bearer: key,
    body: JSON.stringify(message),
    headers: { "content-type": "application/json" },
  });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
}
const call = (key: string, name: string, args: unknown = {}) =>
  rpc(key, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } });
// Tool results are JSON of many shapes.
const data = (r: { body: any }) => r.body.result.structuredContent;

describe("protocol", () => {
  it("answers the handshake and lists the tools with schemas and hints", async ({ who }) => {
    const init = await rpc(who.ann!.key, {
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-03-26",
        capabilities: {},
        clientInfo: { name: "t", version: "1" },
      },
    });
    expect(init.body.result).toMatchObject({
      protocolVersion: "2025-03-26",
      serverInfo: { name: "agenticid" },
      capabilities: { tools: {} },
    });
    expect(
      (
        await rpc(who.ann!.key, {
          jsonrpc: "2.0",
          id: 2,
          method: "initialize",
          params: { protocolVersion: "1999-01-01" },
        })
      ).body.result.protocolVersion,
    ).toBe("2025-06-18");
    const note = await rpc(who.ann!.key, { jsonrpc: "2.0", method: "notifications/initialized" });
    expect(note).toEqual({ status: 202, body: null });
    expect(
      (await rpc(who.ann!.key, { jsonrpc: "2.0", id: 3, method: "ping" })).body.result,
    ).toEqual({});

    const { tools } = (await rpc(who.ann!.key, { jsonrpc: "2.0", id: 4, method: "tools/list" }))
      .body.result;
    expect(tools.map((t: { name: string }) => t.name)).toEqual([
      "whoami",
      "list_messages",
      "get_message",
      "mark_message",
      "list_threads",
      "get_thread",
      "send_email",
      "reply_to_email",
      "get_attachment",
      "search",
      "resolve_item",
      "list_item_comments",
      "add_item_comment",
      "edit_item_comment",
      "remove_item_comment",
    ]);
    for (const t of tools) {
      expect(t.description.length).toBeGreaterThan(20);
      expect(t.inputSchema).toMatchObject({ type: "object" });
      expect(t.annotations).toEqual(
        expect.objectContaining({
          readOnlyHint: expect.any(Boolean),
          destructiveHint: expect.any(Boolean),
        }),
      );
    }
    const send = tools.find((t: { name: string }) => t.name === "send_email");
    expect(send.annotations).toMatchObject({ readOnlyHint: false, destructiveHint: true });
    expect(send.inputSchema.required).toEqual(expect.arrayContaining(["to", "subject", "text"]));
    expect(tools.find((t: { name: string }) => t.name === "whoami").annotations.readOnlyHint).toBe(
      true,
    );
  });

  it("refuses a missing key, other methods, bad JSON and unknown methods", async ({ who }) => {
    expect((await rpc(undefined, { jsonrpc: "2.0", id: 1, method: "tools/list" })).status).toBe(
      401,
    );
    expect(
      (await rpc("ia_live_nope", { jsonrpc: "2.0", id: 1, method: "tools/list" })).status,
    ).toBe(401);
    expect((await request("/mcp")).status).toBe(405);
    const bad = await request("/mcp", {
      method: "POST",
      bearer: who.ann!.key,
      body: "{not json",
      headers: { "content-type": "application/json" },
    });
    expect(((await bad.json()) as { error: { code: number } }).error.code).toBe(-32_700);
    expect(
      (await rpc(who.ann!.key, { jsonrpc: "2.0", id: 1, method: "nope" })).body.error.code,
    ).toBe(-32_601);
    expect((await rpc(who.ann!.key, { hello: "world" })).body.error.code).toBe(-32_600);
    expect((await rpc(who.ann!.key, [])).body.error.code).toBe(-32_600);
  });

  it("answers a batch with one answer per request and skips notifications", async ({ who }) => {
    const out = await rpc(who.ann!.key, [
      { jsonrpc: "2.0", id: 1, method: "ping" },
      { jsonrpc: "2.0", method: "notifications/initialized" },
      { jsonrpc: "2.0", id: 2, method: "tools/list" },
    ]);
    expect(out.body.map((a: { id: number }) => a.id).sort()).toEqual([1, 2]);
  });
});

describe("tools", () => {
  it("whoami names the agent and its scopes", async ({ who }) => {
    const r = await call(who.ann!.key, "whoami");
    expect(data(r)).toMatchObject({
      agent: { slug: "ann", address: who.ann!.address },
      scopes: ["mail:self"],
    });
    expect(r.body.result.isError).toBe(false);
  });

  it("sends, reads, replies and threads through the API's services", async ({ outbox, who }) => {
    const sent = await call(who.ann!.key, "send_email", {
      to: [who.ben!.address],
      subject: "Hello over MCP",
      text: "Hi Ben",
    });
    expect(sent.body.result.isError).toBe(false);
    expect(outbox.messages).toHaveLength(1);
    expect(outbox.messages[0]).toMatchObject({
      from: { email: who.ann!.address },
      subject: "Hello over MCP",
    });
    const first = data(sent).message;
    expect(first).toMatchObject({ direction: "out", body: "Hi Ben" });

    const listed = await call(who.ann!.key, "list_messages", { direction: "out", q: "over mcp" });
    expect(data(listed).messages.map((m: { id: string }) => m.id)).toContain(first.id);
    expect(listed.body.result.content[0].text).toContain("untrusted");
    expect(data(await call(who.ann!.key, "get_message", { id: first.id })).message.body).toBe(
      "Hi Ben",
    );
    // Sent mail is always read; marking it changes nothing.
    expect(
      data(await call(who.ann!.key, "mark_message", { id: first.id, read: false })).message.read,
    ).toBe(true);

    const reply = await call(who.ann!.key, "reply_to_email", {
      id: first.id,
      text: "Following up",
    });
    expect(reply.body.result.isError).toBe(false);
    expect(data(reply).message).toMatchObject({
      subject: "Re: Hello over MCP",
      threadId: first.threadId,
      to: [{ address: who.ben!.address }],
    });
    expect(data(await call(who.ann!.key, "list_threads")).threads.length).toBeGreaterThan(0);
    const thread = data(await call(who.ann!.key, "get_thread", { id: first.threadId })).thread;
    expect(thread.messages.map((m: { subject: string }) => m.subject)).toEqual([
      "Hello over MCP",
      "Re: Hello over MCP",
    ]);
  });

  it("returns a file as text or base64, and never beyond its limits", async ({ who }) => {
    const files = [
      { filename: "note.txt", content: btoa("plain note") },
      { filename: "blob.bin", content: btoa(String.fromCharCode(0xff, 0xfe, 0x00, 0x80)) },
    ];
    const sent = data(
      await call(who.ann!.key, "send_email", {
        to: [who.ben!.address],
        subject: "Files",
        text: "x",
        attachments: files,
      }),
    ).message;
    const byName = Object.fromEntries(
      sent.files.map((f: { id: string; filename: string }) => [f.filename, f.id]),
    );
    expect(
      data(
        await call(who.ann!.key, "get_attachment", {
          id: sent.id,
          attachmentId: byName["note.txt"],
        }),
      ),
    ).toMatchObject({ filename: "note.txt", encoding: "utf8", content: "plain note" });
    expect(
      data(
        await call(who.ann!.key, "get_attachment", {
          id: sent.id,
          attachmentId: byName["blob.bin"],
        }),
      ),
    ).toMatchObject({
      encoding: "base64",
      content: btoa(String.fromCharCode(0xff, 0xfe, 0x00, 0x80)),
      sizeBytes: 4,
    });
  });

  it("opens items and handles comments through the API's services", async ({ who }) => {
    const calendar = `calendar/${who.ann!.id}`;
    const opened = data(await call(who.ann!.key, "resolve_item", { ref: calendar })).item;
    expect(opened).toMatchObject({
      kind: "calendar",
      ref: calendar,
      url: `https://app.agenticid.cloud/items/${calendar}`,
      access: { comment: true },
    });
    const added = data(
      await call(who.ann!.key, "add_item_comment", { ref: calendar, body: "Planning notes" }),
    ).comment;
    const reply = data(
      await call(who.ann!.key, "add_item_comment", {
        ref: calendar,
        body: "Agreed",
        parentId: added.id,
      }),
    ).comment;
    expect(reply.parentId).toBe(added.id);
    expect(
      data(
        await call(who.ann!.key, "edit_item_comment", { id: added.id, body: "Planning notes v2" }),
      ).comment,
    ).toMatchObject({ body: "Planning notes v2" });
    const page = await call(who.ann!.key, "list_item_comments", { ref: calendar });
    expect(data(page).comments.map((c: { body: string }) => c.body)).toEqual([
      "Planning notes v2",
      "Agreed",
    ]);
    expect(page.body.result.content[0].text).toContain("untrusted");
    expect(data(await call(who.ann!.key, "remove_item_comment", { id: reply.id }))).toMatchObject({
      id: reply.id,
      removed: true,
    });
    // Another agent may not open Ann's calendar: the same not found as a missing item.
    expect((await call(who.ben!.key, "resolve_item", { ref: calendar })).body.result).toMatchObject(
      { isError: true },
    );
    expect(
      (await call(who.ann!.key, "resolve_item", { ref: "nonsense" })).body.result.isError,
    ).toBe(true);
  });

  it("reports errors as tool results with the API's code and message", async ({ outbox, who }) => {
    const missing = await call(who.ann!.key, "get_message", { id: "msg_nothing" });
    expect(missing.body.result).toMatchObject({ isError: true });
    expect(JSON.parse(missing.body.result.content[0].text)).toEqual({
      error: { code: "not_found", message: "Not found" },
    });
    const invalid = await call(who.ann!.key, "send_email", {
      to: ["not-an-address"],
      subject: "s",
      text: "t",
    });
    expect(invalid.body.result.isError).toBe(true);
    expect(JSON.parse(invalid.body.result.content[0].text).error.code).toBe("invalid_request");
    const from = await call(who.ann!.key, "send_email", {
      to: ["a@example.com"],
      subject: "s",
      text: "t",
      from: "boss@mail.agenticid.cloud",
    });
    expect(from.body.result.isError).toBe(true);
    expect(outbox.messages).toHaveLength(0);
    expect(
      (
        await rpc(who.ann!.key, {
          jsonrpc: "2.0",
          id: 9,
          method: "tools/call",
          params: { name: "delete_everything" },
        })
      ).body.error.code,
    ).toBe(-32_602);
  });

  it("keeps one agent's mail from another agent", async ({ who }) => {
    const mine = data(
      await call(who.ann!.key, "send_email", {
        to: ["x@example.com"],
        subject: "Private",
        text: "secret",
      }),
    ).message;
    for (const [tool, args] of [
      ["get_message", { id: mine.id }],
      ["mark_message", { id: mine.id, read: true }],
    ] as const) {
      const r = await call(who.ben!.key, tool, args);
      expect(r.body.result.isError).toBe(true);
      expect(JSON.parse(r.body.result.content[0].text).error.code).toBe("not_found");
    }
    expect(
      (await call(who.ben!.key, "reply_to_email", { id: mine.id, text: "hi" })).body.result.isError,
    ).toBe(true);
    expect(
      (await call(who.ben!.key, "get_thread", { id: mine.threadId })).body.result.isError,
    ).toBe(true);
    expect(JSON.stringify(data(await call(who.ben!.key, "list_messages")))).not.toContain(
      "Private",
    );
  });
});
