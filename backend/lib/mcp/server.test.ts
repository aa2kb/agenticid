import { expect, it, vi } from "vitest";

import { mcpResponse } from "./server";

const env = vi.hoisted(() => ({ CUTOVER_READ_ONLY: "off" }));
vi.mock("void/db", async () => (await import("../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", () => ({ env }));
vi.mock("../keys/actor", () => ({
  actorForKey: async (header: string | undefined) =>
    header === "Bearer known" ? { agentId: "ag_1", scopes: [] } : null,
}));

const ping = { jsonrpc: "2.0", id: 1, method: "ping" };
const callOf = (name: string): object => ({
  jsonrpc: "2.0",
  id: 1,
  method: "tools/call",
  params: { name },
});
const sendBody = async (body: string, authorization = "Bearer known"): Promise<Response> =>
  mcpResponse(
    new Request("https://x.test/mcp", { method: "POST", body, headers: { authorization } }),
  );

it("refuses a key it does not know before reading the message", async () => {
  const refused = await sendBody("not json", "Bearer other");
  expect(refused.status).toBe(401);
  expect(refused.headers.get("www-authenticate")).toBe('Bearer realm="agenticid"');
  expect(await refused.json()).toEqual({
    jsonrpc: "2.0",
    id: null,
    error: { code: -32_001, message: "A valid AgenticID API key is required" },
  });
});

it("refuses other methods and messages over 2 MiB", async () => {
  const read = await mcpResponse(new Request("https://x.test/mcp"));
  expect([read.status, read.headers.get("allow")]).toEqual([405, "POST"]);
  const large = await sendBody(" ".repeat(2 * 1024 * 1024 + 1));
  expect(large.status).toBe(413);
  expect(await large.json()).toMatchObject({
    error: { code: -32_600, message: "Request too large" },
  });
});

it("answers 202 without a body when a batch holds only notifications", async () => {
  const quiet = await sendBody(JSON.stringify([{ jsonrpc: "2.0", method: "ping" }]));
  expect([quiet.status, await quiet.text()]).toEqual([202, ""]);
});

it("refuses every call that may change data while the service is read-only", async () => {
  env.CUTOVER_READ_ONLY = "on";
  try {
    for (const name of ["send_email", "remove_item_comment", "no_such_tool"]) {
      expect((await sendBody(JSON.stringify(callOf(name)))).status, name).toBe(503);
      expect((await sendBody(JSON.stringify([ping, callOf(name)]))).status, name).toBe(503);
    }
    expect((await sendBody(JSON.stringify(ping))).status).toBe(200);
  } finally {
    env.CUTOVER_READ_ONLY = "off";
  }
  const unknown = await sendBody(JSON.stringify(callOf("no_such_tool")));
  expect(await unknown.json()).toMatchObject({
    error: { code: -32_602, message: "Unknown tool: no_such_tool" },
  });
});
