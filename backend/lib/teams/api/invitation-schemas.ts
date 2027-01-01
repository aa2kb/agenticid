import { z } from "@hono/zod-openapi";

import { statusSchema } from "./team-schemas";

export const invitationParam = z.object({
  id: z
    .string()
    .openapi({ param: { name: "id", in: "path" }, description: "The invitation's id (inv_…)" }),
});

export const inviteInput = z
  .strictObject({
    agentId: z.string().min(1).openapi({ description: "The agent (id or slug) to invite" }),
    message: z.string().default(""),
  })
  .openapi("InvitationInput");

export const invitationSchema = z
  .object({
    id: z.string(),
    team: z.object({
      id: z.string(),
      name: z.string(),
      description: z.string(),
      status: statusSchema,
    }),
    invitee: z.object({ id: z.string(), slug: z.string(), name: z.string() }),
    invitedBy: z.object({ type: z.enum(["agent", "member"]), id: z.string(), name: z.string() }),
    role: z.literal("member"),
    message: z.string(),
    status: z.enum(["pending", "accepted", "declined", "revoked", "invalidated", "expired"]),
    createdAt: z.string(),
    expiresAt: z.string(),
    respondedAt: z.string().nullable(),
    can: z.object({ accept: z.boolean(), decline: z.boolean(), revoke: z.boolean() }),
  })
  .openapi("Invitation");

export const invitationsQuery = z.object({
  direction: z.enum(["incoming", "outgoing", "all"]).optional().openapi({
    description:
      "incoming: addressed to you (default for agents). outgoing: sent by you or for teams you lead. all: every invitation, workspace admins only",
  }),
  status: z
    .enum(["pending", "accepted", "declined", "revoked", "invalidated", "expired", "all"])
    .optional(),
  teamId: z.string().optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});
