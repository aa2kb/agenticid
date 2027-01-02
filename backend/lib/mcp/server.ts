/**
 * The MCP server (docs/mcp.md): Streamable HTTP, stateless, JSON responses, one agent key per request.
 * JSON-RPC by hand: initialize, notifications, ping, tools/list and tools/call are all it speaks.
 */
import { z } from "@hono/zod-openapi";

import { readOnly, retryWrite } from "@/server/cutover";

import { ApiProblem } from "../api/problem";
import { actorForKey } from "../keys/actor";
import type { Actor } from "../keys/actor";
import { forReading } from "../keys/for-reading";
import { parseJson } from "../shared/parse-json";
import { toolByName, tools, UNTRUSTED } from "./tools";

const LATEST = "2025-06-18";
const SUPPORTED = [LATEST, "2025-03-26", "2024-11-05"];
const MAX_BODY_BYTES = 2 * 1024 * 1024;

type Id = string | number | null;
type Rpc = { jsonrpc: "2.0"; id?: Id; method: string; params?: unknown };

const reply = (id: Id, result: unknown) => ({ jsonrpc: "2.0" as const, id, result });
const failure = (id: Id, code: number, message: string) => ({
  jsonrpc: "2.0" as const,
  id,
  error: { code, message },
});

const request = z.object({
  jsonrpc: z.literal("2.0"),
  id: z.union([z.string(), z.number(), z.null()]).optional(),
  method: z.string(),
  params: z.unknown().optional(),
});

const listed = tools.map((t) => ({
  name: t.name,
  title: t.title,
  description: t.description,
  inputSchema: z.toJSONSchema(t.input, { io: "input", target: "draft-7" }),
  annotations: { title: t.title, ...t.annotations },
}));

const toolResult = (data: unknown, untrusted: boolean | undefined, isError = false) => ({
  content: [
    ...(untrusted ? [{ type: "text", text: UNTRUSTED }] : []),
    { type: "text", text: JSON.stringify(data) },
  ],
  ...(isError ? {} : { structuredContent: data }),
  isError,
});

async function callTool(actor: Actor, params: unknown) {
  const { name, arguments: args } = (params ?? {}) as { name?: string; arguments?: unknown };
  const tool = typeof name === "string" ? toolByName.get(name) : undefined;
  if (!tool) return { error: failure(null, -32_602, `Unknown tool: ${String(name)}`).error };
  const parsed = tool.input.safeParse(args ?? {});
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = issue?.path.join(".");
    return {
      result: toolResult(
        {
          error: {
            code: "invalid_request",
            message: [field, issue?.message].filter(Boolean).join(": ") || "Invalid input",
          },
        },
        false,
        true,
      ),
    };
  }
  try {
    const { agent, ...input } = parsed.data as { agent?: string };
    const reader = tool.annotations.readOnlyHint ? await forReading(actor, agent) : actor;
    const { data, untrusted } = await tool.run(reader, input as never);
    return { result: toolResult(data, untrusted) };
  } catch (error) {
    if (error instanceof ApiProblem) {
      return {
        result: toolResult({ error: { code: error.code, message: error.message } }, false, true),
      };
    }
    console.error(error);
    return {
      result: toolResult(
        { error: { code: "internal", message: "Something went wrong" } },
        false,
        true,
      ),
    };
  }
}

/** One request object; null when it was a notification (nothing to answer). */
async function handle(actor: Actor, raw: unknown) {
  const parsed = request.safeParse(raw);
  if (!parsed.success) return failure(null, -32_600, "Invalid request");
  const { id, method, params } = parsed.data as Rpc;
  const isNotification = id === undefined;
  if (isNotification) return null;
  switch (method) {
    case "initialize": {
      const asked = (params as { protocolVersion?: string } | undefined)?.protocolVersion;
      return reply(id, {
        protocolVersion: asked && SUPPORTED.includes(asked) ? asked : LATEST,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "agenticid", title: "AgenticID", version: "1.0.0" },
        instructions: `Your own AgenticID inbox: read, send and reply to email. ${UNTRUSTED}`,
      });
    }
    case "ping": {
      return reply(id, {});
    }
    case "tools/list": {
      return reply(id, { tools: listed });
    }
    case "tools/call": {
      const outcome = await callTool(actor, params);
      return "error" in outcome && outcome.error
        ? { jsonrpc: "2.0" as const, id, error: outcome.error }
        : reply(id, outcome.result);
    }
    default: {
      return failure(id, -32_601, `Method not found: ${method}`);
    }
  }
}

const json = (body: unknown, status = 200, headers: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store", ...headers },
  });

export async function mcpResponse(req: Request): Promise<Response> {
  if (req.method !== "POST") return new Response(null, { status: 405, headers: { allow: "POST" } });
  const actor = await actorForKey(req.headers.get("authorization") ?? undefined);
  if (!actor) {
    return json(failure(null, -32_001, "A valid AgenticID API key is required"), 401, {
      "www-authenticate": 'Bearer realm="agenticid"',
    });
  }
  const text = await req.text();
  if (text.length > MAX_BODY_BYTES) return json(failure(null, -32_600, "Request too large"), 413);
  const raw = parseJson(text);
  if (raw === undefined) return json(failure(null, -32_700, "Parse error"));
  if (
    readOnly() &&
    (Array.isArray(raw) ? raw : [raw]).some(
      (item) =>
        item?.method === "tools/call" &&
        !toolByName.get(item.params?.name)?.annotations.readOnlyHint,
    )
  ) {
    return retryWrite();
  }
  if (Array.isArray(raw)) {
    if (raw.length === 0) return json(failure(null, -32_600, "Invalid request"));
    const answers = (await Promise.all(raw.map((item) => handle(actor, item)))).filter(
      (a) => a !== null,
    );
    return answers.length > 0 ? json(answers) : new Response(null, { status: 202 });
  }
  const answer = await handle(actor, raw);
  return answer ? json(answer) : new Response(null, { status: 202 });
}
