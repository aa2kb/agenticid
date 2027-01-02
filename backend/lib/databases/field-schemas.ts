import { z } from "@hono/zod-openapi";

import { FIELD_TYPES } from "@/lib/databases/field-types";
import { LIMITS } from "@/lib/databases/limits";

import { flagSchema, valueSchema } from "./schema-parts";

export const fieldSchema = z
  .object({
    id: z.string(),
    name: z.string().openapi({ description: "The bare name, like `contact_email`" }),
    type: z.enum(FIELD_TYPES),
    key: z.string().openapi({
      description:
        "The full key `<name>__<type suffix>`: the real column name and the key used in row data, filters, sorting and selection",
    }),
    label: z.string(),
    required: z.boolean(),
    default: valueSchema,
    settings: z.record(z.string(), z.unknown()),
    position: z.number(),
    archived: z.boolean(),
    updatedAt: z.number().openapi({
      description:
        "When the field was last changed (ms). Send it back with a change (`PATCH`) so the change never replaces a newer edit",
    }),
  })
  .openapi("DatabaseField");

export const fieldsQuery = z.object({ archived: flagSchema.optional() });

export const fieldInput = z
  .strictObject({
    name: z.string().min(1).max(LIMITS.nameMax).openapi({
      example: "contact_email",
      description:
        "The bare name: lower case letters, digits and single underscores. Never include the type suffix; `__` is refused",
    }),
    type: z.enum(FIELD_TYPES),
    label: z.string().max(LIMITS.labelMax).optional(),
    required: z.boolean().optional(),
    default: valueSchema.optional(),
    settings: z.record(z.string(), z.unknown()).optional().openapi({
      description:
        "Per type: `maxLength`; `min`/`max`; `precision`/`scale` (min and max of a decimal are strings); `options` ([{ key, label }]); `table` for a relation",
    }),
  })
  .openapi("DatabaseFieldInput");

export const fieldUpdate = z
  .strictObject({
    name: z
      .string()
      .min(1)
      .max(LIMITS.nameMax)
      .optional()
      .openapi({ description: "Renames the field; the full key changes with it" }),
    type: z.enum(FIELD_TYPES).optional().openapi({
      description:
        "Changes the type; the suffix and the full key change, values are converted and invalid ones reported before anything changes",
    }),
    label: z.string().max(LIMITS.labelMax).optional(),
    required: z.boolean().optional(),
    default: valueSchema.optional(),
    settings: z.record(z.string(), z.unknown()).optional(),
    clearInvalid: z.boolean().optional().openapi({
      description: "Set values that cannot be converted to empty instead of refusing the change",
    }),
    preview: z
      .boolean()
      .optional()
      .openapi({ description: "Only report the impact; change nothing" }),
    updatedAt: z.number().int().optional().openapi({
      description:
        "The field's `updatedAt` as you read it. Required unless `preview` is true: missing answers 428 `version_required`, a different current value 409 `version_conflict`",
    }),
  })
  .openapi("DatabaseFieldUpdate");

export const impactSchema = z.object({
  rows: z.number(),
  invalid: z.number(),
  rewrites: z.number(),
  samples: z.array(z.object({ id: z.string(), value: valueSchema, message: z.string() })),
});
export const fieldUpdateSchema = z
  .object({ field: fieldSchema, impact: impactSchema, applied: z.boolean() })
  .openapi("DatabaseFieldUpdateResult");
