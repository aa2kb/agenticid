import { expect } from "vitest";
import { z } from "zod";

import { rpc } from "./rpc";

const description = z.object({
  name: z.string(),
  description: z.string(),
  inputSchema: z.object({ type: z.string(), required: z.array(z.string()).optional() }),
  annotations: z.object({ readOnlyHint: z.boolean(), destructiveHint: z.boolean() }),
});

function checkTools(body: unknown): void {
  const {
    result: { tools },
  } = z.object({ result: z.object({ tools: z.array(description) }) }).parse(body);
  expect(tools.map((tool) => tool.name)).toEqual([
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
  for (const tool of tools) {
    expect(tool.description.length).toBeGreaterThan(20);
    expect(tool.inputSchema).toMatchObject({ type: "object" });
    expect(tool.annotations.readOnlyHint).toBeTypeOf("boolean");
    expect(tool.annotations.destructiveHint).toBeTypeOf("boolean");
  }
  const send = tools.find((tool) => tool.name === "send_email");
  expect(send?.annotations).toMatchObject({ readOnlyHint: false, destructiveHint: true });
  expect(send?.inputSchema.required).toEqual(expect.arrayContaining(["to", "subject", "text"]));
  expect(tools.find((tool) => tool.name === "whoami")?.annotations.readOnlyHint).toBe(true);
}

/** Check negotiation, notifications, ping and the full advertised tool contract. */
export async function checkProtocol(key: string): Promise<void> {
  const init = await rpc(key, {
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: {
      protocolVersion: "2025-03-26",
      capabilities: {},
      clientInfo: { name: "t", version: "1" },
    },
  });
  expect(init.body).toMatchObject({
    result: {
      protocolVersion: "2025-03-26",
      serverInfo: { name: "agenticid" },
      capabilities: { tools: {} },
    },
  });
  const fallback = await rpc(key, {
    jsonrpc: "2.0",
    id: 2,
    method: "initialize",
    params: { protocolVersion: "1999-01-01" },
  });
  expect(fallback.body).toMatchObject({ result: { protocolVersion: "2025-06-18" } });
  const note = await rpc(key, { jsonrpc: "2.0", method: "notifications/initialized" });
  expect(note).toEqual({ status: 202, body: null });
  const ping = await rpc(key, { jsonrpc: "2.0", id: 3, method: "ping" });
  expect(z.object({ result: z.unknown() }).parse(ping.body).result).toEqual({});
  checkTools((await rpc(key, { jsonrpc: "2.0", id: 4, method: "tools/list" })).body);
}
