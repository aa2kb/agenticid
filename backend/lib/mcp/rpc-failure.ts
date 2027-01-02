import { RPC_CODES } from "./rpc";
import type { RpcAnswer } from "./rpc";

/** The answer to a message that could not be read or may not be sent, so it names no request. */
export const rpcFailure = (code: keyof typeof RPC_CODES, message: string): RpcAnswer => ({
  jsonrpc: "2.0",
  id: null,
  error: { code: RPC_CODES[code], message },
});
