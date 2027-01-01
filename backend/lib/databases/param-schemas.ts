import { z } from "@hono/zod-openapi";

const path = (name: string, description: string): z.ZodString =>
  z.string().openapi({ param: { name, in: "path" }, description });

export const databaseParam = z.object({ id: path("id", "The database id (dbs_…)") });
export const tableParam = databaseParam.extend({
  table: path("table", "The table key, like `orders`"),
});
export const fieldParam = tableParam.extend({
  field: path("field", "The full field key, like `contact_email__email`"),
});
export const rowParam = tableParam.extend({ row: path("row", "The row id") });
export const commentParam = databaseParam.extend({
  commentId: path("commentId", "The comment id (cm_…)"),
});
export const grantParam = databaseParam.extend({ grantId: path("grantId", "The grant id (dg_…)") });
