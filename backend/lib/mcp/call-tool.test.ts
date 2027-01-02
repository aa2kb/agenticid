import { expect, it, vi } from "vitest";

import { getAgent } from "../agents/get-agent";
import { ApiProblemError } from "../api/problem";
import { callTool } from "./call-tool";

vi.mock("void/db", async () => (await import("../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../tests/support/clerk")).voidEnvMock());
vi.mock("../agents/get-agent", () => ({ getAgent: vi.fn() }));

const actor = {
  workspaceId: "ws_1",
  workspaceSlug: "one",
  mailDomain: "mail.agenticid.cloud",
  agentId: "ag_1",
  keyId: "key_1",
  scopes: [],
};
const refusal = (code: string, message: string): object => ({
  result: {
    content: [{ type: "text", text: JSON.stringify({ error: { code, message } }) }],
    isError: true,
  },
});

it("names the argument that is wrong", async () => {
  const wrong = await callTool(actor, { name: "get_message", arguments: { id: "" } });
  expect(wrong).toEqual(
    refusal("invalid_request", "id: Too small: expected string to have >=1 characters"),
  );
});

it("answers what the service refuses, and hides what it did not expect", async () => {
  const logged = vi.spyOn(console, "error").mockReturnValue();
  vi.mocked(getAgent)
    .mockRejectedValueOnce(new ApiProblemError(404, "not_found", "No such agent"))
    .mockRejectedValueOnce(new TypeError("secret detail"));
  expect(await callTool(actor, { name: "whoami" })).toEqual(refusal("not_found", "No such agent"));
  expect(logged).not.toHaveBeenCalled();
  expect(await callTool(actor, { name: "whoami" })).toEqual(
    refusal("internal", "Something went wrong"),
  );
  expect(logged).toHaveBeenCalledTimes(1);
});

it("treats a call without a tool name as an unknown tool", async () => {
  for (const params of [undefined, null, [], {}]) {
    expect(await callTool(actor, params)).toEqual({
      error: { code: -32_602, message: "Unknown tool: undefined" },
    });
  }
});
