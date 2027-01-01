/** The Databases API's shapes, declared once: validation and the OpenAPI description come from these. */
import { z } from "@hono/zod-openapi";

import { FIELD_TYPES, LIMITS } from "@/lib/databases/fields";

import { linkFields } from "../items/link-schema";

const role = z.enum(["viewer", "commenter", "editor", "owner"]);
const value = z.union([z.string(), z.number(), z.boolean(), z.null()]);
const path = (name: string, description: string): z.ZodString =>
  z.string().openapi({ param: { name, in: "path" }, description });

export const navigationQuery = z.object({
  databaseId: z
    .string()
    .min(1)
    .max(128)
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
export const navigationSchema = z
  .object({
    databases: z.array(
      z.object({
        id: z.string(),
        state: z.enum(["ready", "unavailable"]),
        tables: z.array(z.object({ key: z.string(), label: z.string() })),
        can: z.object({ open: z.boolean(), retry: z.boolean() }),
      }),
    ),
    next: z.string().nullable(),
  })
  .openapi("DatabaseNavigation");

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
    role: role.openapi({ description: "What the calling agent may do on this database" }),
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
    name: z.string().min(1).max(80).openapi({ example: "Orders" }),
    description: z.string().max(500).optional(),
    teamId: z.string().nullable().optional().openapi({
      description:
        "Make the database belong to one of your teams (the team gets the Editor role). Omit for a personal database that starts private to you",
    }),
  })
  .openapi("DatabaseInput");

export const databaseUpdate = z
  .strictObject({
    name: z.string().min(1).max(80).optional(),
    description: z.string().max(500).optional(),
  })
  .openapi("DatabaseUpdate");
export const databaseListQuery = z.object({
  archived: z
    .enum(["true", "false", "1", "0"])
    .optional()
    .openapi({ description: "`true` lists archived databases instead" }),
});
export const usageQuery = z.object({
  refresh: z.enum(["true", "false", "1", "0"]).optional().openapi({
    description: "Measure again now instead of using a measurement less than a minute old",
  }),
});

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
    default: value,
    settings: z.record(z.string(), z.unknown()),
    position: z.number(),
    archived: z.boolean(),
    updatedAt: z.number().openapi({
      description:
        "When the field was last changed (ms). Send it back with a change (`PATCH`) so the change never replaces a newer edit",
    }),
  })
  .openapi("DatabaseField");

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
    default: value.optional(),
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
    default: value.optional(),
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
  samples: z.array(z.object({ id: z.string(), value, message: z.string() })),
});
export const fieldUpdateSchema = z
  .object({ field: fieldSchema, impact: impactSchema, applied: z.boolean() })
  .openapi("DatabaseFieldUpdateResult");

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
      .record(z.string(), value)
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
  archived: z.enum(["true", "false", "1", "0"]).optional(),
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

export const timelineQuery = z.object({
  filter: z.enum(["all", "comments", "activity"]).optional(),
  limit: z.coerce.number().int().min(1).max(LIMITS.pageMax).optional(),
  cursor: z.string().optional(),
});
export const timelineSchema = z
  .object({
    entries: z.array(
      z.union([
        z.object({
          id: z.string(),
          kind: z.literal("comment"),
          author: z.string(),
          body: z.string(),
          createdAt: z.number(),
          editedAt: z.number().nullable(),
        }),
        z.object({
          id: z.string(),
          kind: z.literal("activity"),
          action: z.string(),
          actor: z.string(),
          createdAt: z.number(),
          changes: z.array(z.unknown()),
        }),
      ]),
    ),
    counts: z.object({ all: z.number(), comments: z.number(), activity: z.number() }),
    next: z.string().nullable(),
  })
  .openapi("DatabaseTimeline");

export const commentSchema = z
  .object({
    id: z.string(),
    tableKey: z.string(),
    rowId: z.string(),
    author: z.string(),
    body: z.string(),
    createdAt: z.number(),
    editedAt: z.number().nullable(),
  })
  .openapi("DatabaseComment");
export const commentInput = z
  .strictObject({ body: z.string().min(1).max(LIMITS.commentMax) })
  .openapi("DatabaseCommentInput");

export const grantSchema = z
  .object({
    id: z.string(),
    subject: z.object({
      type: z.enum(["agent", "team", "user", "workspace"]),
      id: z.string(),
      name: z.string(),
      email: z.string().optional(),
      kind: z.enum(["custom", "all_agents"]).optional(),
      archived: z.boolean().optional(),
    }),
    role,
    createdAt: z.number(),
    updatedAt: z.number(),
  })
  .openapi("DatabaseGrant");
export const grantInput = z
  .strictObject({
    subjectType: z.enum(["agent", "team", "user", "workspace"]).openapi({
      description:
        "`agent`: one agent. `team`: one agent team, or All Agents (every active agent). `user`: one person of the workspace. `workspace`: the whole workspace, every agent and every member",
    }),
    subjectId: z.string().min(1).openapi({
      description:
        "An agent id (ag_…), an agent team id (tm_…), a person id (us_…, from `candidates`) or the workspace id (`workspace.id` from `candidates`)",
    }),
    role,
  })
  .openapi("DatabaseGrantInput");
export const grantUpdate = z.strictObject({ role }).openapi("DatabaseGrantUpdate");
export const candidatesSchema = z.object({
  agents: z.array(z.object({ id: z.string(), name: z.string(), slug: z.string() })),
  teams: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      kind: z.enum(["custom", "all_agents"]),
      label: z.string(),
    }),
  ),
  people: z.array(z.object({ id: z.string(), name: z.string(), email: z.string() })),
  workspace: z.object({ id: z.string(), name: z.string() }),
});
