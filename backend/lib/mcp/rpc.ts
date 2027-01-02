/** The JSON-RPC 2.0 messages the MCP server speaks. */
import { z } from "@hono/zod-openapi";

export const rpcRequest = z.object({
  jsonrpc: z.literal("2.0"),
  id: z.union([z.string(), z.number(), z.null()]).optional(),
  method: z.string(),
  params: z.unknown().optional(),
});

export type RpcId = NonNullable<z.infer<typeof rpcRequest>["id"]> | null;
export type RpcError = { code: number; message: string };
export type RpcAnswer = { jsonrpc: "2.0"; id: RpcId } & ({ result: unknown } | { error: RpcError });

/** The error codes of JSON-RPC, and the server's own for a missing key. */
export const RPC_CODES = {
  parseError: -32_700,
  invalidRequest: -32_600,
  methodNotFound: -32_601,
  invalidParams: -32_602,
  unauthorized: -32_001,
} as const;
