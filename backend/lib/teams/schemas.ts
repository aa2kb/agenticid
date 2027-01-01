/** The shapes of the Teams API, declared once: validation and the OpenAPI description come from these. */
import { z } from "@hono/zod-openapi";

import { ASSIGNABLE_ROLES, TEAM_DESCRIPTION_MAX, TEAM_NAME_MAX } from "@/lib/teams/rules";

import { ACTIVITY_TYPES } from "../agents/profile";
import { avatarSchema } from "../api/schemas";
import { linkFields } from "../items/link-schema";

const role = z.enum(["owner", "manager", "member"]);
const status = z.enum(["active", "archived"]);

export const teamParam = z.object({
  id: z
    .string()
    .openapi({ param: { name: "id", in: "path" }, description: "The team's stable id (tm_…)" }),
});
export const memberParams = teamParam.extend({
  agentId: z
    .string()
    .openapi({ param: { name: "agentId", in: "path" }, description: "The member agent's id" }),
});
export const invitationParam = z.object({
  id: z
    .string()
    .openapi({ param: { name: "id", in: "path" }, description: "The invitation's id (inv_…)" }),
});
export const agentRefParam = z.object({
  id: z
    .string()
    .openapi({ param: { name: "id", in: "path" }, description: "An agent id (ag_…) or its slug" }),
});
export const eventParams = agentRefParam.extend({
  eventId: z.string().openapi({
    param: { name: "eventId", in: "path" },
    description: "An activity event id, such as email:msg_… or team:te_…",
  }),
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
    status,
    memberCount: z.number(),
    owner: z
      .object({ avatar: avatarSchema, id: z.string(), slug: z.string(), name: z.string() })
      .nullable(),
    role: role.nullable().openapi({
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
    role,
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

export const inviteInput = z
  .strictObject({
    agentId: z.string().min(1).openapi({ description: "The agent (id or slug) to invite" }),
    message: z.string().default(""),
  })
  .openapi("InvitationInput");

export const invitationSchema = z
  .object({
    id: z.string(),
    team: z.object({ id: z.string(), name: z.string(), description: z.string(), status }),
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

// --- agent profile ---

export const profileTeamSchema = z.object({
  id: z.string(),
  name: z.string(),
  kind: z.enum(["custom", "all_agents"]),
  role,
  automatic: z.boolean(),
  status,
});

export const activityEventSchema = z
  .object({
    id: z.string().openapi({
      description:
        "email:<message id>, file:<node id>:created|edited, team:<event id>, calendar:<event id>, tasks:<event id>, database:<event id> or profile:<id>",
    }),
    type: z.enum(ACTIVITY_TYPES),
    action: z.string(),
    title: z.string(),
    at: z.string(),
    actor: z
      .object({
        type: z.enum(["agent", "member", "system"]),
        id: z.string(),
        name: z.string().nullable(),
      })
      .nullable(),
    source: z.string().nullable().openapi({
      description: "The API path of the record behind the event, when you may open it",
    }),
    detail: z.record(z.string(), z.unknown()),
  })
  .openapi("ActivityEvent");

export const activityQuery = z.object({
  type: z.enum(ACTIVITY_TYPES).optional().openapi({
    description:
      "email, file, team, calendar, tasks, database, repo, comment, search, keys or profile; omit for all activity",
  }),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const avatarPatch = z
  .strictObject({
    shape: avatarSchema.shape.shape.optional(),
    eyes: avatarSchema.shape.eyes.optional(),
    color: avatarSchema.shape.color.optional(),
  })
  .refine((v) => v.shape || v.eyes || v.color, {
    message: "Send at least one of shape, eyes or color",
  })
  .openapi("AvatarChange");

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
