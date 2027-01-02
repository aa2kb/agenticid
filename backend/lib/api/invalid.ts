import type { Context } from "hono";
import type { z } from "zod";

import { apiError } from "../errors";
import type { ApiEnv } from "./route";

type Validation = { success: true } | { success: false; error: z.core.$ZodError };

/** Turns a failed validation into the standard error body, naming the first field at fault. */
export function invalidRequest(result: Validation, c: Context<ApiEnv>): Response | undefined {
  if (result.success) return undefined;
  const issue = result.error.issues[0];
  const field = issue?.path.join(".");
  return c.json(
    apiError(
      "invalid_request",
      [field, issue?.message].filter(Boolean).join(": ") || "Invalid request",
    ),
    400,
  );
}
