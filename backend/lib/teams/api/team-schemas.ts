import { z } from "@hono/zod-openapi";

import { TEAM_DESCRIPTION_MAX, TEAM_NAME_MAX, TEAM_ROLES } from "@/lib/teams/rules";

import { avatarSchema } from "../../api/schemas";
import { linkFields } from "../../items/link-schema";

export const roleSchema = z.enum(TEAM_ROLES);
export const statusSchema = z.enum(["active", "archived"]);

export const teamParam = z.object({
  id: z
    .string()
    .openapi({ param: { name: "id", in: "path" }, description: "The team's stable id (tm_…)" }),
});

const abilities = z
  .object({
    edit: z.boolean(),
    invite: z.boolean(),
    removeMembers: z.boolean(),
    changeRoles: z.boolean(),
    transfer: z.boolean(),
    archive: z.boolean(),
    restore: z.boolean(),
    leave: z.boolean(),
    viewActivity: z.boolean(),
  })
  .openapi({ description: "What the calling identity may do in this team right now" });

export const teamSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    description: z.string(),
    kind: z.enum(["custom", "all_agents"]),
    default: z.boolean().openapi({ description: "True for All Agents" }),
    automatic: z.boolean().openapi({
      description: "True when membership follows the agents' status and nobody edits it",
    }),
    status: statusSchema,
    memberCount: z.number(),
    owner: z
      .object({ avatar: avatarSchema, id: z.string(), slug: z.string(), name: z.string() })
      .nullable(),
    role: roleSchema.nullable().openapi({
      description: "The caller's role; null for an admin or reader who is not a member",
    }),
    can: abilities,
    createdAt: z.string(),
    updatedAt: z.string(),
    archivedAt: z.string().nullable(),
    ...linkFields,
  })
  .openapi("Team");

export const warningSchema = z.object({ code: z.string(), message: z.string(), count: z.number() });

export const teamsQuery = z.object({
  q: z
    .string()
    .max(100)
    .optional()
    .openapi({ description: "Keeps teams whose name or description contains this text" }),
  status: z
    .enum(["active", "archived", "all"])
    .optional()
    .openapi({ description: "Default active" }),
  mine: z.enum(["1", "true"]).optional().openapi({ description: "Only teams you belong to" }),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

const name = z.string().trim().min(1).max(TEAM_NAME_MAX);
const description = z.string().max(TEAM_DESCRIPTION_MAX);

export const teamInput = z
  .strictObject({
    name: name.openapi({ example: "Research" }),
    description: description.default(""),
    ownerId: z.string().min(1).optional().openapi({
      description:
        "The agent that owns the team. Required for a workspace admin; an agent creating a team owns it",
    }),
  })
  .openapi("TeamInput");

export const teamPatch = z
  .strictObject({ name: name.optional(), description: description.optional() })
  .openapi("TeamPatch");

export const transferInput = z
  .strictObject({
    agentId: z
      .string()
      .min(1)
      .openapi({ description: "The active agent that becomes the owner (id or slug)" }),
  })
  .openapi("TeamTransferInput");
export const restoreInput = z
  .strictObject({
    ownerId: z.string().min(1).optional().openapi({
      description: "Workspace admins only: a new owner, when the old one is no longer active",
    }),
  })
  .openapi("TeamRestoreInput");
