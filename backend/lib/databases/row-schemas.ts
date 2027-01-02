import { z } from "@hono/zod-openapi";

import { LIMITS } from "@/lib/databases/limits";

import { linkFields } from "../items/link-schema";
import { flagSchema, valueSchema } from "./schema-parts";

export const rowSchema = z
  .object({
    id: z.string(),
    version: z.number().openapi({
      description:
        "Goes up with every change; send it back to refuse overwriting a change you have not seen",
    }),
    createdAt: z.number(),
    updatedAt: z.number(),
    createdBy: z.string(),
    updatedBy: z.string(),
    archivedAt: z.number().nullable(),
    data: z
      .record(z.string(), valueSchema)
      .openapi({ description: 'Values by full field key, like `{ "units__integer": 12 }`' }),
    ...linkFields,
  })
  .openapi("DatabaseRow");

export const rowInput = z
  .strictObject({
    data: z.record(z.string(), z.unknown()).openapi({
      example: { contact_email__email: "orders@example.com", units__integer: 12 },
      description:
        "Values by full field key. Omitted fields take their default; an explicit null stays empty",
    }),
  })
  .openapi("DatabaseRowInput");
export const rowPatch = z
  .strictObject({
    data: z.record(z.string(), z.unknown()),
    version: z.number().int().optional().openapi({
      description:
        "The row `version` you read. Required (it is optional in the schema only so that a missing one gets the specific answer): a missing version answers 428 `version_required`, a different current version 409 `version_conflict`, so an update never replaces a newer edit",
    }),
  })
  .openapi("DatabaseRowUpdate");

const many = z.union([z.string(), z.array(z.string())]);
export const rowsQuery = z.object({
  limit: z.coerce.number().int().min(1).max(LIMITS.pageMax).optional(),
  cursor: z.string().optional(),
  q: z
    .string()
    .max(100)
    .optional()
    .openapi({ description: "Keeps rows whose text fields contain this" }),
  sort: z.string().optional().openapi({
    description: "A full field key, `created_at` or `updated_at`; a leading `-` sorts descending",
  }),
  filter: many.optional().openapi({
    description:
      "`<full key>:<operator>[:<value>]`, repeatable. Operators: eq, neq, gt, gte, lt, lte, contains, in, empty, notempty",
  }),
  fields: z.string().optional().openapi({ description: "Comma-separated full keys to return" }),
  archived: flagSchema.optional(),
});
export const rowsSchema = z
  .object({
    rows: z.array(rowSchema),
    next: z.string().nullable(),
    total: z
      .number()
      .nullable()
      .openapi({ description: "The number of matching rows; sent with the first page only" }),
    labels: z.record(z.string(), z.record(z.string(), z.string())).openapi({
      description: "For each relation field, the label of each row it points at on this page",
    }),
  })
  .openapi("DatabaseRows");
