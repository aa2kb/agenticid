import { isRecord } from "@/lib/is-record";

import { ApiProblemError } from "../api/problem";
import type { Actor } from "../keys/actor";
import { logFailure } from "../log-failure";
import { RPC_CODES } from "./rpc";
import type { RpcError } from "./rpc";
import type { ToolResult } from "./tool";
import { toolByName } from "./tools";
import { UNTRUSTED } from "./untrusted";

type Content = { type: "text"; text: string };
type CallResult = { content: Content[]; structuredContent?: unknown; isError: boolean };

const asText = (data: unknown): Content => ({ type: "text", text: JSON.stringify(data) });

function succeeded({ data, untrusted }: ToolResult): CallResult {
  const warning: Content[] = untrusted ? [{ type: "text", text: UNTRUSTED }] : [];
  return { content: [...warning, asText(data)], structuredContent: data, isError: false };
}

const refused = (code: string, message: string): CallResult => ({
  content: [asText({ error: { code, message } })],
  isError: true,
});

/** Runs a tool. What a tool refuses is its result, so the agent reads why; only an unknown tool is a protocol error. */
export async function callTool(
  actor: Actor,
  params: unknown,
): Promise<{ result: CallResult } | { error: RpcError }> {
  const { arguments: args, name } = isRecord(params) ? params : {};
  const tool = toolByName.get(name);
  if (!tool) {
    return { error: { code: RPC_CODES.invalidParams, message: `Unknown tool: ${String(name)}` } };
  }
  const call = tool.prepare(args ?? {});
  if ("problem" in call) return { result: refused("invalid_request", call.problem) };
  try {
    return { result: succeeded(await call.run(actor)) };
  } catch (error) {
    if (error instanceof ApiProblemError) return { result: refused(error.code, error.message) };
    logFailure(`MCP tool ${tool.name} failed`, "error")(error);
    return { result: refused("internal", "Something went wrong") };
  }
}
