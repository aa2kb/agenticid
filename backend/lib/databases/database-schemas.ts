import { z } from "@hono/zod-openapi";

import { linkFields } from "../items/link-schema";
import { DATABASE_NAME_MAX } from "./clean-database-name";
import { flagSchema, roleSchema } from "./schema-parts";

export const usageSchema = z
  .object({
    usedBytes: z.number().nullable(),
    limitBytes: z.number(),
    availableBytes: z.number().nullable(),
    measuredAt: z.number().nullable(),
    state: z.enum(["measured", "stale", "unavailable"]).openapi({
      description:
        "`measured`: fresh; `stale`: the last measurement is more than 10 minutes old or could not be renewed; `unavailable`: never measured. Never shown as zero",
    }),
    ratio: z.number().nullable(),
  })
  .openapi("DatabaseUsage");

export const databaseSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    description: z.string(),
    status: z.enum(["active", "archived"]),
    scope: z.object({
      type: z.enum(["personal", "team"]),
      teamId: z.string().nullable(),
      teamName: z.string().nullable(),
    }),
    role: roleSchema.openapi({ description: "What the calling agent may do on this database" }),
    creator: z.object({ id: z.string(), name: z.string() }),
    storage: z.enum(["ready", "provisioning", "failed"]).openapi({
      description:
        "Whether the database's own D1 exists and its schema is installed. Data operations answer 503 until it is ready",
    }),
    usage: usageSchema,
    createdAt: z.number(),
    updatedAt: z.number(),
    ...linkFields,
  })
  .openapi("Database");

export const databaseInput = z
  .strictObject({
    name: z.string().min(1).max(DATABASE_NAME_MAX).openapi({ example: "Orders" }),
    description: z.string().max(500).optional(),
    teamId: z.string().nullable().optional().openapi({
      description:
        "Make the database belong to one of your teams (the team gets the Editor role). Omit for a personal database that starts private to you",
    }),
  })
  .openapi("DatabaseInput");

export const databaseUpdate = z
  .strictObject({
    name: z.string().min(1).max(DATABASE_NAME_MAX).optional(),
    description: z.string().max(500).optional(),
  })
  .openapi("DatabaseUpdate");
export const databaseListQuery = z.object({
  archived: flagSchema
    .optional()
    .openapi({ description: "`true` lists archived databases instead" }),
});
export const usageQuery = z.object({
  refresh: flagSchema.optional().openapi({
    description: "Measure again now instead of using a measurement less than a minute old",
  }),
});
