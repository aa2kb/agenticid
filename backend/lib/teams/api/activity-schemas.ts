import { z } from "@hono/zod-openapi";

export const teamActivitySchema = z
  .object({
    id: z.string(),
    action: z.string(),
    at: z.string(),
    actor: z.object({
      type: z.enum(["agent", "member", "system"]),
      id: z.string(),
      name: z.string().nullable(),
    }),
    subject: z.object({ id: z.string(), name: z.string().nullable() }).nullable(),
    detail: z.record(z.string(), z.unknown()),
  })
  .openapi("TeamActivity");

export const teamActivityQuery = z.object({
  action: z
    .string()
    .optional()
    .openapi({ description: "Only this action, such as member_invited or ownership_transferred" }),
  actor: z
    .string()
    .optional()
    .openapi({ description: "Only this actor (an agent id or a member id)" }),
  since: z.string().optional().openapi({ description: "From this time on (ISO date)" }),
  until: z.string().optional().openapi({ description: "Before this time (ISO date)" }),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});
