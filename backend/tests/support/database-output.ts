import { z } from "@hono/zod-openapi";

import { databaseSchema } from "@/server/databases/database-schemas";
import { fieldSchema } from "@/server/databases/field-schemas";
import { navigationSchema } from "@/server/databases/navigation-schemas";
import { rowSchema, rowsSchema } from "@/server/databases/row-schemas";
import { candidatesSchema, grantSchema } from "@/server/databases/sharing-schemas";
import { overviewSchema, tableSchema } from "@/server/databases/table-schemas";
import { commentSchema, timelineSchema } from "@/server/databases/timeline-schemas";

type Result = { readonly data: unknown };

function reader<Data>(schema: z.ZodType<Data>): (result: Result) => Data {
  return ({ data }) => schema.parse(data);
}

/** Validate fields consumed by database tests without changing the raw API and CLI traces. */
export const databaseOutput = {
  database: reader(z.object({ database: databaseSchema }).transform((value) => value.database)),
  databases: reader(
    z.object({ databases: databaseSchema.array() }).transform((value) => value.databases),
  ),
  team: reader(z.object({ team: z.object({ id: z.string() }) }).transform((value) => value.team)),
  row: reader(z.object({ row: rowSchema }).transform((value) => value.row)),
  table: reader(z.object({ table: tableSchema }).transform((value) => value.table)),
  field: reader(z.object({ field: fieldSchema }).transform((value) => value.field)),
  fields: reader(z.object({ fields: fieldSchema.array() }).transform((value) => value.fields)),
  grant: reader(z.object({ grant: grantSchema }).transform((value) => value.grant)),
  grants: reader(z.object({ grants: grantSchema.array() }).transform((value) => value.grants)),
  comment: reader(z.object({ comment: commentSchema }).transform((value) => value.comment)),
  message: reader(
    z
      .object({ error: z.object({ message: z.string() }) })
      .transform((value) => value.error.message),
  ),
  feed: reader(z.object({ events: z.array(z.object({ type: z.string() })) })),
  profile: reader(z.object({ counts: z.object({ databases: z.number() }) })),
  candidates: reader(candidatesSchema),
  navigation: reader(navigationSchema),
  rows: reader(rowsSchema),
  timeline: reader(timelineSchema),
  overview: reader(overviewSchema),
} as const;
