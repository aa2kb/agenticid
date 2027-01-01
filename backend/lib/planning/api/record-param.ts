import { z } from "@hono/zod-openapi";

/** The path parameter of one record; `prefix` is how the ids of its kind start. */
export const recordParam = (name: string, prefix: string): z.ZodObject<{ id: z.ZodString }> =>
  z.object({
    id: z.string().openapi({
      param: { name: "id", in: "path" },
      description: `The ${name}'s id (${prefix}_…)`,
    }),
  });
