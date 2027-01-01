import { env } from "void/env";

import { ApiProblem } from "./api/problem";

/** Operator switch. Normal operation requires no setting. */
export const readOnly = (): boolean => env.CUTOVER_READ_ONLY === "on";

export const retryWrite = (): Response =>
  Response.json(
    {
      error: {
        code: "temporarily_read_only",
        message: "Maintenance in progress. Retry this write shortly.",
      },
    },
    { status: 503, headers: { "Retry-After": "60", "Cache-Control": "no-store" } },
  );

/** MCP also checks each tool in a batch before dispatch. Git fetch is a read over POST. */
export function blocksWrite(method: string, path: string): boolean {
  if (method === "HEAD" || method === "GET" || method === "OPTIONS") return false;
  if (
    method === "POST" &&
    (path === "/mcp" || (path.startsWith("/git/") && path.endsWith("/git-upload-pack")))
  ) {
    return false;
  }
  return true;
}

export function refuseWrite(): never {
  throw new ApiProblem(
    503,
    "temporarily_read_only",
    "Maintenance in progress. Retry this write shortly.",
  );
}

/** Only single, application-generated SELECTs. Values are bound separately. No arbitrary SQL input. */
export function requireSelect(text: string): void {
  if (
    !/^\s*select\b/i.test(text) ||
    /;|--|\/\*|\b(into|insert|update|delete|replace|returning|drop|alter|create|truncate|merge|nextval|setval|set_config|load_extension|writefile)\b/i.test(
      text,
    )
  ) {
    refuseWrite();
  }
}
