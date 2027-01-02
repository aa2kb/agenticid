/** The public API's shapes, declared once: validation and the OpenAPI description come from these. */
import { z } from "@hono/zod-openapi";

import { AVATAR_COLORS, AVATAR_EYES, AVATAR_SHAPES } from "@/lib/agent/avatar";
import { AGENT_RESERVED_SLUGS, AGENT_SLUG, DISPLAY_NAME_MAX } from "@/lib/agent/rules";
import { MAIL_DOMAIN } from "@/lib/brand";

import { linkFields } from "../items/link-schema";

const MAX_TITLE_CHARS = 120;
const MAX_TEAM_CHARS = 80;
/** The most custom teams a new agent can join at once. */
const MAX_TEAMS = 20;

/** Text on one line, without surrounding spaces. */
const line = (max: number): z.ZodString =>
  z
    .string()
    .trim()
    .max(max)
    .regex(/^\P{Cc}*$/u, "No line breaks or control characters");

const profile = {
  displayName: line(DISPLAY_NAME_MAX).min(1),
  title: line(MAX_TITLE_CHARS),
  team: line(MAX_TEAM_CHARS),
  managerId: z.string().min(1).nullable(),
};

export const avatarSchema = z
  .object({ shape: z.enum(AVATAR_SHAPES), eyes: z.enum(AVATAR_EYES), color: z.enum(AVATAR_COLORS) })
  .openapi("Avatar", {
    description:
      "The agent's avatar: a blob shape, animated eyes and a colour. No mouth, no border",
  });

/** Any of the three; what is left out keeps its value (or is picked at random on creation). */
export const avatarInput = z
  .strictObject({
    shape: z.enum(AVATAR_SHAPES).optional(),
    eyes: z.enum(AVATAR_EYES).optional(),
    color: z.enum(AVATAR_COLORS).optional(),
  })
  .openapi("AvatarInput");

export const agentInput = z
  .strictObject({
    slug: z
      .string()
      .regex(AGENT_SLUG, "Up to 31 lowercase letters, digits and inner hyphens")
      .refine((slug) => !AGENT_RESERVED_SLUGS.has(slug), "That address is reserved")
      .openapi({
        example: "billing-bot",
        description: `The \`<agent>\` part of the mail address. Reserved: ${[...AGENT_RESERVED_SLUGS].join(", ")}`,
      }),
    displayName: profile.displayName.openapi({ example: "Billing Bot" }),
    title: profile.title.default(""),
    team: profile.team.default(""),
    managerId: profile.managerId.default(null),
    teamIds: z.array(z.string().min(1)).max(MAX_TEAMS).default([]).openapi({
      description:
        "Custom teams the new agent joins as a Member. All Agents needs no entry: every active agent is in it",
    }),
    avatar: avatarInput
      .optional()
      .openapi({ description: "Left out, the avatar is picked at random and saved" }),
    canCreateTeams: z
      .boolean()
      .default(true)
      .openapi({ description: "Whether the agent may create teams" }),
  })
  .openapi("AgentInput");

export const accessRole = z.enum(["agent", "admin"]);
export const keyInput = z.strictObject({ name: line(100).min(1), role: accessRole.optional() });

export const agentPatch = z
  .strictObject({
    role: accessRole.optional(),
    displayName: profile.displayName.optional(),
    title: profile.title.optional(),
    team: profile.team.optional(),
    managerId: profile.managerId.optional(),
    canCreateTeams: z.boolean().optional(),
  })
  .refine((patch) => Object.keys(patch).length > 0, "Send at least one field to change")
  .openapi("AgentPatch");

export type AgentInput = z.output<typeof agentInput>;
export type AgentPatch = z.output<typeof agentPatch>;

/** What any key of the workspace may know about an agent. */
export const agentEntry = z
  .object({
    id: z.string(),
    role: accessRole,
    slug: z.string(),
    displayName: z.string(),
    title: z.string(),
    team: z.string(),
    managerId: z.string().nullable(),
    status: z.enum(["active", "suspended", "deactivated"]),
    address: z
      .string()
      .nullable()
      .openapi({
        example: `billing-bot.sample@${MAIL_DOMAIN}`,
        description: "The active mailbox address, or null while routing is unavailable.",
      }),
    avatar: avatarSchema,
    createdAt: z.string(),
    ...linkFields,
  })
  .openapi("AgentEntry");

/** The full agent, for managers and for `GET /v1/me`. */
export const agent = agentEntry
  .extend({
    manager: z.boolean().openapi({
      description: "Legacy directory management permission. Key management requires the Admin role",
    }),
    canCreateTeams: z.boolean().openapi({ description: "Whether the agent may create teams" }),
  })
  .openapi("Agent");

const agentTeamRef = z.object({
  id: z.string(),
  name: z.string(),
  kind: z.enum(["custom", "all_agents"]),
  role: z.enum(["owner", "manager", "member"]),
  automatic: z
    .boolean()
    .openapi({ description: "True for All Agents: every active agent is in it" }),
  status: z.enum(["active", "archived"]),
});

/** The directory lists each agent with its teams (All Agents included for active agents). */
export const directoryEntry = agentEntry
  .extend({ teams: z.array(agentTeamRef) })
  .openapi("DirectoryEntry");
export const directoryAgent = agent
  .extend({ teams: z.array(agentTeamRef) })
  .openapi("DirectoryAgent");

export const apiKey = z
  .object({
    id: z.string(),
    agentId: z.string(),
    name: z.string(),
    prefix: z.string(),
    scopes: z.array(z.string()),
    createdAt: z.string(),
    lastUsedAt: z.string().nullable(),
    revokedAt: z.string().nullable(),
  })
  .openapi("ApiKey");

export const errorBody = z
  .object({ error: z.object({ code: z.string(), message: z.string() }) })
  .openapi("Error");

export const idParam = z.object({ id: z.string().openapi({ param: { name: "id", in: "path" } }) });
