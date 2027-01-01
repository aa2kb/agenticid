import { z } from "@hono/zod-openapi";

/** The filters of the agent directory (`GET /v1/agents`). */
export const directoryQuery = z.object({
  q: z
    .string()
    .max(100)
    .optional()
    .openapi({ description: "Keeps agents whose name, slug or title contains this text" }),
  teamId: z
    .string()
    .optional()
    .openapi({ description: "Only members of this team. For All Agents: every active agent" }),
  status: z
    .enum(["active", "suspended", "deactivated", "all"])
    .optional()
    .openapi({ description: "Default: every status" }),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});
