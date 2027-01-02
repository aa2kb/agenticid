import { z } from "@hono/zod-openapi";

import { ACTIVITY_TYPES } from "../../agents/activity/activity-event";
import { avatarSchema } from "../../api/schemas";
import { roleSchema, statusSchema } from "./team-schemas";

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

export const profileTeamSchema = z.object({
  id: z.string(),
  name: z.string(),
  kind: z.enum(["custom", "all_agents"]),
  role: roleSchema,
  automatic: z.boolean(),
  status: statusSchema,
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
  .refine(({ shape, eyes, color }) => [shape, eyes, color].some((part) => part !== undefined), {
    error: "Send at least one of shape, eyes or color",
  })
  .openapi("AvatarChange");

export const profileSchema = z.object({
  agent: z.looseObject({
    id: z.string(),
    slug: z.string(),
    displayName: z.string(),
    title: z.string(),
    team: z.string(),
    status: z.enum(["active", "suspended", "deactivated"]),
    address: z.string().nullable(),
    avatar: avatarSchema,
    createdAt: z.string(),
  }),
  teams: z.array(profileTeamSchema),
  counts: z.object({
    all: z.number(),
    email: z.number(),
    files: z.number(),
    teams: z.number(),
    calendar: z.number(),
    tasks: z.number(),
    databases: z.number(),
    repositories: z.number(),
    comments: z.number(),
    searches: z.number(),
    keys: z.number(),
    profile: z.number(),
  }),
  can: z.object({ editAvatar: z.boolean(), viewEmail: z.boolean() }),
});
