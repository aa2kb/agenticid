import { z } from "@hono/zod-openapi";

import { LIMITS } from "@/lib/databases/fields";

import { linkFields } from "../items/link-schema";
import { fieldInput, fieldSchema } from "./field-schemas";

export const tableSchema = z
  .object({
    key: z.string(),
    label: z.string(),
    position: z.number(),
    archived: z.boolean(),
    updatedAt: z.number().openapi({
      description: "When the table was last changed (ms). Send it back with a label change",
    }),
    fields: z.array(fieldSchema),
    ...linkFields,
  })
  .openapi("DatabaseTable");

export const tableInput = z
  .strictObject({
    key: z.string().min(1).max(LIMITS.nameMax).openapi({
      example: "orders",
      description: "The table's real name: lower case letters, digits and single underscores",
    }),
    label: z.string().max(LIMITS.labelMax).optional(),
    fields: z
      .array(fieldInput)
      .optional()
      .openapi({ description: "Initial fields, each with a bare name and a type" }),
  })
  .openapi("DatabaseTableInput");
export const tableUpdate = z
  .strictObject({
    label: z.string().min(1).max(LIMITS.labelMax),
    updatedAt: z.number().int().optional().openapi({
      description:
        "The table's `updatedAt` as you read it. Required: missing answers 428 `version_required`, a different current value 409 `version_conflict`",
    }),
  })
  .openapi("DatabaseTableUpdate");

export const overviewSchema = z
  .object({
    tables: z.array(
      z.object({ key: z.string(), label: z.string(), fields: z.number(), rows: z.number() }),
    ),
    totals: z.object({ tables: z.number(), rows: z.number() }),
  })
  .openapi("DatabaseOverview");
