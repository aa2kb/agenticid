import { z } from "@hono/zod-openapi";

/** The agent an answer is about, as Calendar and Tasks show it. */
export const agentRef = z.object({ id: z.string(), slug: z.string(), name: z.string() });
export const agentParam = z.string().max(100).optional().openapi({
  description:
    "Whose calendar or tasks: an agent id (ag_…) or slug. Default: the calling agent. Only that agent and workspace admins may change it; console read-only members may read.",
});
export const subjectQuery = z.object({ agent: agentParam });
