import { z } from "@hono/zod-openapi";

const DATABASE_ID_MAX = 128;

export const navigationQuery = z.object({
  databaseId: z
    .string()
    .min(1)
    .max(DATABASE_ID_MAX)
    .optional()
    .openapi({ description: "Retry just this visible database. Omit cursor." }),
  cursor: z
    .string()
    .regex(/^dbs_[a-zA-Z0-9_-]{1,120}$/)
    .optional()
    .openapi({ description: "The previous page's next value" }),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(100)
    .optional()
    .openapi({ description: "Databases per page (default 25)" }),
});

const tableName = z.object({ key: z.string(), label: z.string() });
const navigationDatabase = z.object({
  id: z.string(),
  state: z.enum(["ready", "unavailable"]),
  tables: z.array(tableName),
  can: z.object({ open: z.boolean(), retry: z.boolean() }),
});
export const navigationSchema = z
  .object({ databases: z.array(navigationDatabase), next: z.string().nullable() })
  .openapi("DatabaseNavigation");
