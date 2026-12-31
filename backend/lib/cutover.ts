import { env } from "void/env";

/** Operator switch. Normal operation requires no setting. */
export const readOnly = () => env.CUTOVER_READ_ONLY === "on";

export const retryWrite = () => Response.json(
  { error: { code: "temporarily_read_only", message: "Maintenance in progress. Retry this write shortly." } },
  { status: 503, headers: { "Retry-After": "60", "Cache-Control": "no-store" } },
);

/** MCP also checks each tool in a batch before dispatch. Git fetch is a read over POST. */
export function blocksWrite(method: string, path: string) {
  if (method === "HEAD" || method === "GET" || method === "OPTIONS") return false;
  if (method === "POST" && (path === "/mcp" || (path.startsWith("/git/") && path.endsWith("/git-upload-pack")))) return false;
  return true;
}
