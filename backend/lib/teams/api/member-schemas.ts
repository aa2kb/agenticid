import { z } from "@hono/zod-openapi";

import { ASSIGNABLE_ROLES } from "@/lib/teams/rules";

import { avatarSchema } from "../../api/schemas";
import { roleSchema, teamParam } from "./team-schemas";

export const memberParams = teamParam.extend({
  agentId: z
    .string()
    .openapi({ param: { name: "agentId", in: "path" }, description: "The member agent's id" }),
});

export const rolePatch = z
  .strictObject({
    role: z
      .string()
      .min(1)
      .openapi({
        description: `${ASSIGNABLE_ROLES.join(" or ")}. Ownership moves only by transfer; anything else is 400 invalid_role`,
        example: "manager",
      }),
  })
  .openapi("MemberRoleInput");

export const memberSchema = z
  .object({
    agentId: z.string(),
    slug: z.string(),
    name: z.string(),
    title: z.string(),
    status: z.enum(["active", "suspended", "deactivated"]),
    role: roleSchema,
    automatic: z.boolean(),
    joinedAt: z.string(),
    avatar: avatarSchema,
  })
  .openapi("TeamMember");

export const membersQuery = z.object({
  q: z.string().max(100).optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});
