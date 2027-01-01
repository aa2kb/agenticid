import { z } from "@hono/zod-openapi";

import { roleSchema } from "./schema-parts";

const subjectType = z.enum(["agent", "team", "user", "workspace"]);

export const grantSchema = z
  .object({
    id: z.string(),
    subject: z.object({
      type: subjectType,
      id: z.string(),
      name: z.string(),
      email: z.string().optional(),
      kind: z.enum(["custom", "all_agents"]).optional(),
      archived: z.boolean().optional(),
    }),
    role: roleSchema,
    createdAt: z.number(),
    updatedAt: z.number(),
  })
  .openapi("DatabaseGrant");
export const grantInput = z
  .strictObject({
    subjectType: subjectType.openapi({
      description:
        "`agent`: one agent. `team`: one agent team, or All Agents (every active agent). `user`: one person of the workspace. `workspace`: the whole workspace, every agent and every member",
    }),
    subjectId: z.string().min(1).openapi({
      description:
        "An agent id (ag_…), an agent team id (tm_…), a person id (us_…, from `candidates`) or the workspace id (`workspace.id` from `candidates`)",
    }),
    role: roleSchema,
  })
  .openapi("DatabaseGrantInput");
export const grantUpdate = z.strictObject({ role: roleSchema }).openapi("DatabaseGrantUpdate");
export const candidatesSchema = z.object({
  agents: z.array(z.object({ id: z.string(), name: z.string(), slug: z.string() })),
  teams: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      kind: z.enum(["custom", "all_agents"]),
      label: z.string(),
    }),
  ),
  people: z.array(z.object({ id: z.string(), name: z.string(), email: z.string() })),
  workspace: z.object({ id: z.string(), name: z.string() }),
});
