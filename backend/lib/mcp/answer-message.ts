import { z } from "@hono/zod-openapi";

import { isRecord } from "@/lib/is-record";

import type { Actor } from "../keys/actor";
import { callTool } from "./call-tool";
import { RPC_CODES, rpcRequest } from "./rpc";
import type { RpcAnswer, RpcError } from "./rpc";
import { rpcFailure } from "./rpc-failure";
import { tools } from "./tools";
import { UNTRUSTED } from "./untrusted";

const LATEST = "2025-06-18";
const SUPPORTED: ReadonlySet<unknown> = new Set([LATEST, "2025-03-26", "2024-11-05"]);

type Outcome = { result: unknown } | { error: RpcError };
type Method = (actor: Actor, params: unknown) => Outcome | Promise<Outcome>;

const LISTED = tools.map(({ annotations, description, input, name, title }) => ({
  name,
  title,
  description,
  inputSchema: z.toJSONSchema(input, { io: "input", target: "draft-7" }),
  annotations: { title, ...annotations },
}));

function initialize(params: unknown): Outcome {
  const asked = isRecord(params) ? params.protocolVersion : undefined;
  return {
    result: {
      protocolVersion: SUPPORTED.has(asked) ? asked : LATEST,
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: "agenticid", title: "AgenticID", version: "1.0.0" },
      instructions: `Your own AgenticID inbox: read, send and reply to email. ${UNTRUSTED}`,
    },
  };
}

const METHODS: ReadonlyMap<string, Method> = new Map<string, Method>([
  ["initialize", (_actor, params) => initialize(params)],
  ["ping", () => ({ result: {} })],
  ["tools/list", () => ({ result: { tools: LISTED } })],
  ["tools/call", callTool],
]);

/** Answers one message; null when it was a notification (nothing to answer). */
export async function answerMessage(actor: Actor, message: unknown): Promise<RpcAnswer | null> {
  const parsed = rpcRequest.safeParse(message);
  if (!parsed.success) return rpcFailure("invalidRequest", "Invalid request");
  const { id, method, params } = parsed.data;
  if (id === undefined) return null;
  const answer = METHODS.get(method);
  if (answer) return { jsonrpc: "2.0", id, ...(await answer(actor, params)) };
  const error = { code: RPC_CODES.methodNotFound, message: `Method not found: ${method}` };
  return { jsonrpc: "2.0", id, error };
}
