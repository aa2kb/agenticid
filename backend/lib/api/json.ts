import type { z } from "@hono/zod-openapi";

/** An answer whose body is JSON of this shape. */
export const json = <T extends z.ZodType>(
  schema: T,
  description: string,
): { description: string; content: { "application/json": { schema: T } } } => ({
  description,
  content: { "application/json": { schema } },
});
