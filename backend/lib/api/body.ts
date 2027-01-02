import type { z } from "@hono/zod-openapi";

/** A request body that must be there and be JSON. */
export const body = <T extends z.ZodType>(
  schema: T,
): { required: boolean; content: { "application/json": { schema: T } } } => ({
  required: true,
  content: { "application/json": { schema } },
});
