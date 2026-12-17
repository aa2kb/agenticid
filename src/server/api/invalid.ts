/** Turns a failed validation into the standard error body, naming the first field at fault. */
import type { Hook } from "@hono/zod-openapi";
import type { ApiEnv } from "./route";
import { apiError } from "../errors";

// oxlint-disable-next-line typescript/no-explicit-any -- the hook serves every route's input and path types
export const invalidRequest: Hook<any, ApiEnv, any, any> = (result, c) => {
  if (result.success) return;
  const issue = result.error.issues[0];
  const field = issue?.path.join(".");
  return c.json(apiError("invalid_request", [field, issue?.message].filter(Boolean).join(": ") || "Invalid request"), 400);
};
