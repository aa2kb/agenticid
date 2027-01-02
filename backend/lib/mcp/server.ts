/**
 * The MCP server (docs/mcp.md): Streamable HTTP, stateless, JSON responses, one agent key per request.
 * JSON-RPC by hand: initialize, notifications, ping, tools/list and tools/call are all it speaks.
 */
import { readOnly } from "@/server/cutover";
import { retryWrite } from "@/server/cutover/retry-write";

import { actorForKey } from "../keys/actor";
import type { Actor } from "../keys/actor";
import { parseJson } from "../shared/parse-json";
import { answerMessage } from "./answer-message";
import { changesData } from "./changes-data";
import { rpcFailure } from "./rpc-failure";

const MAX_BODY_LENGTH = 2 * 1024 * 1024;

const json = (body: unknown, init: { status?: number; headers?: object } = {}): Response =>
  Response.json(body, {
    ...init,
    headers: {
      "content-type": "application/json",
      "cache-control": "no-store",
      ...init.headers,
    },
  });
const nothingToAnswer = (): Response => new Response(null, { status: 202 });

async function answerBatch(actor: Actor, batch: unknown[]): Promise<Response> {
  if (batch.length === 0) return json(rpcFailure("invalidRequest", "Invalid request"));
  const answers = await Promise.all(batch.map(async (message) => answerMessage(actor, message)));
  const shown = answers.filter((answer) => answer !== null);
  return shown.length > 0 ? json(shown) : nothingToAnswer();
}

async function answerBody(actor: Actor, text: string): Promise<Response> {
  if (text.length > MAX_BODY_LENGTH) {
    return json(rpcFailure("invalidRequest", "Request too large"), { status: 413 });
  }
  const body = parseJson(text);
  if (body === undefined) return json(rpcFailure("parseError", "Parse error"));
  const messages: unknown[] = Array.isArray(body) ? body : [body];
  if (readOnly() && messages.some((message) => changesData(message))) return retryWrite();
  if (Array.isArray(body)) return answerBatch(actor, messages);
  const answer = await answerMessage(actor, body);
  return answer ? json(answer) : nothingToAnswer();
}

/** Answers one request to the MCP endpoint for the agent whose key it carries. */
export async function mcpResponse(request: Request): Promise<Response> {
  if (request.method !== "POST") {
    return new Response(null, { status: 405, headers: { allow: "POST" } });
  }
  const actor = await actorForKey(request.headers.get("authorization") ?? undefined);
  if (actor) return answerBody(actor, await request.text());
  return json(rpcFailure("unauthorized", "A valid AgenticID API key is required"), {
    status: 401,
    headers: { "www-authenticate": 'Bearer realm="agenticid"' },
  });
}
