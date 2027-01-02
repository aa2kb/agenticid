import { z } from "@hono/zod-openapi";

import { errorBody } from "../../api/schemas";

const slug = z.string().trim().toLowerCase().max(200);

export const availabilityQuery = z.object({ slug });
export const availabilityAnswer = z.object({
  slug: z.string(),
  available: z.boolean(),
  reason: z.string().nullable(),
});
export const addressAnswer = z
  .object({
    slug: z.string(),
    mailDomain: z.string(),
    impact: z.string(),
    canEdit: z.boolean(),
    nextAllowedAt: z.string().nullable(),
    serverTime: z.string(),
  })
  .openapi("WorkspaceAddress");
export const addressChange = z.strictObject({ currentSlug: slug, slug, confirm: z.literal(true) });
export const cooldownAnswer = errorBody.extend({
  nextAllowedAt: z.string(),
  serverTime: z.string(),
});
