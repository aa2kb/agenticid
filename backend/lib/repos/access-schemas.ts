/** The shapes of sharing a repository. */
import { z } from "@hono/zod-openapi";

import { grantRole, identitySchema, subjectSchema } from "./subject-schemas";

export const accessSchema = z
  .object({
    id: z.string(),
    subject: subjectSchema,
    role: grantRole,
    createdAt: z.number(),
    updatedAt: z.number(),
  })
  .openapi("RepositoryAccess");
export const accessListSchema = z
  .object({ owner: identitySchema, access: z.array(accessSchema) })
  .openapi("RepositoryAccessList");
export const accessInput = z
  .strictObject({
    subjectType: z.enum(["agent", "team", "user"]),
    subjectId: z.string().min(1).max(100),
    role: grantRole,
  })
  .openapi("RepositoryAccessInput");
export const accessUpdate = z.strictObject({ role: grantRole }).openapi("RepositoryAccessUpdate");
export const candidatesSchema = z
  .object({
    agents: z.array(z.object({ id: z.string(), name: z.string(), slug: z.string() })),
    teams: z.array(
      z.object({ id: z.string(), name: z.string(), kind: z.enum(["custom", "all_agents"]) }),
    ),
    people: z.array(z.object({ id: z.string(), name: z.string(), email: z.string() })),
  })
  .openapi("RepositoryCandidates");
