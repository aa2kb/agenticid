/** The shapes of Git tokens. */
import { z } from "@hono/zod-openapi";

import { grantRole } from "./subject-schemas";
import { TOKEN_TTL } from "./token-ttl";

export const tokenSchema = z
  .object({
    id: z.string(),
    scope: grantRole,
    prefix: z.string(),
    status: z.enum(["active", "expired", "revoked"]),
    createdAt: z.number(),
    expiresAt: z.number(),
    lastUsedAt: z.number().nullable(),
    revokedAt: z.number().nullable(),
  })
  .openapi("RepositoryToken");
export const tokenInput = z
  .strictObject({
    scope: grantRole,
    expiresIn: z.number().int().min(TOKEN_TTL.min).max(TOKEN_TTL.max).optional().openapi({
      description: "Seconds until the token expires, 60 to 7776000 (90 days). Default 86400",
    }),
  })
  .openapi("RepositoryTokenInput");
export const createdTokenSchema = z
  .object({
    token: tokenSchema,
    secret: z.string().openapi({ description: "Shown this once. It cannot be read again" }),
  })
  .openapi("CreatedRepositoryToken");
