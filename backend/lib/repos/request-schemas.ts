/** What a request to the Repositories API may say: ids in the path, and the query. */
import { z } from "@hono/zod-openapi";

const REF_MAX = 250;
const OFFSET_MAX = 100_000;
const CURSOR_MAX = 20;

const path = (name: string, description: string): z.ZodString =>
  z.string().openapi({ param: { name, in: "path" }, description });

export const repoParam = z.object({ id: path("id", "The repository id (rp_…)") });
export const commitParam = repoParam.extend({
  sha: path("sha", "The full 40 character commit id"),
});
export const accessParam = repoParam.extend({
  grantId: path("grantId", "The access grant id (rg_…)"),
});
export const tokenParam = repoParam.extend({ tokenId: path("tokenId", "The token id (rt_…)") });

export const listQuery = z.object({
  scope: z.enum(["mine", "shared"]).optional().openapi({
    description: "`mine`: repositories you own; `shared`: those shared with you. Omit for both",
  }),
});
const ref = z
  .string()
  .max(REF_MAX)
  .optional()
  .openapi({ description: "A branch, tag or commit id. Default: the default branch" });
export const filesQuery = z.object({
  ref,
  path: z
    .string()
    .max(1000)
    .optional()
    .openapi({ description: "A folder, like `src/lib`. Default: the root" }),
});
export const fileQuery = z.object({
  ref,
  path: z.string().min(1).max(1000).openapi({ description: "The file, like `README.md`" }),
});
export const commitsQuery = z.object({
  ref,
  limit: z.coerce.number().int().min(1).max(100).optional(),
  offset: z.coerce.number().int().min(0).max(OFFSET_MAX).optional(),
});
export const activityQuery = z.object({
  cursor: z.string().max(CURSOR_MAX).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});
