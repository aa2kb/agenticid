import { z } from "@hono/zod-openapi";

/** The agent or person who owns something, as every answer names them. */
export const identitySchema = z.object({
  type: z.enum(["agent", "user"]),
  id: z.string(),
  name: z.string(),
});

/** Anyone a repository can be shared with. */
export const subjectSchema = z.object({
  type: z.enum(["agent", "team", "user"]),
  id: z.string(),
  name: z.string(),
});

export const grantRole = z.enum(["read", "write"]);
