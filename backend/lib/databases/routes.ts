import { OpenAPIHono, z } from "@hono/zod-openapi";
import type { MiddlewareHandler } from "hono";

import { invalidRequest } from "../api/invalid";
import { ApiProblem } from "../api/problem";
import { body, json, keyIdentity, routeWith } from "../api/route";
import type { ApiEnv } from "../api/route";
import { errorBody } from "../api/schemas";
/**
 * The Databases API, written once and mounted twice: /v1/databases… for agent keys and /api/databases… for the
 * console (Clerk session plus the agent the person is acting as). Both call the same services, so both enforce the
 * same permissions. Every operation has a command in the `agenticid` CLI .
 */
import { withSharing, sharingSchema } from "../workspace/sharing";
import type { Who } from "./access";
import {
  addField,
  archiveField,
  archiveTable,
  createTable,
  getField,
  getTable,
  listFields,
  listTables,
  overview,
  updateField,
  updateTable,
} from "./catalog";
import {
  archiveDatabase,
  createDatabase,
  databaseInfo,
  listDatabases,
  retryProvision,
  updateDatabase,
  usage,
} from "./databases";
import { candidates, listGrants, putGrant, revokeGrant, updateGrant } from "./grants";
import { addRow, archiveRow, getRow, listRows, updateRow } from "./rows";
import {
  candidatesSchema,
  commentInput,
  commentParam,
  commentSchema,
  databaseInput,
  databaseListQuery,
  databaseParam,
  databaseSchema,
  databaseUpdate,
  fieldInput,
  fieldParam,
  fieldSchema,
  fieldUpdate,
  fieldUpdateSchema,
  grantInput,
  grantParam,
  grantSchema,
  grantUpdate,
  navigationQuery,
  navigationSchema,
  overviewSchema,
  rowInput,
  rowParam,
  rowPatch,
  rowSchema,
  rowsQuery,
  rowsSchema,
  tableInput,
  tableParam,
  tableSchema,
  tableUpdate,
  timelineQuery,
  timelineSchema,
  usageQuery,
  usageSchema,
} from "./schemas";
import { navigationPage } from "./store";
import { addComment, editComment, getComment, removeComment, timeline } from "./timeline";

const who = (c: {
  var: { actor: { workspaceId: string; readAgentId?: string; agentId: string; userId?: string } };
}): Who => ({
  workspaceId: c.var.actor.workspaceId,
  agentId: c.var.actor.readAgentId ?? c.var.actor.agentId,
  ...(c.var.actor.userId ? { userId: c.var.actor.userId } : {}),
});
const yes = (v: string | undefined): v is "1" | "true" => v === "true" || v === "1";
const list = (v: string | string[] | undefined): string[] | undefined =>
  v === undefined ? undefined : Array.isArray(v) ? v : [v];

const NOT_READY = {
  503: json(
    errorBody,
    "The database's storage is not ready or not configured (`database_not_ready`, `databases_unavailable`, `database_unavailable`)",
  ),
};
const VERSION = {
  428: json(
    errorBody,
    "The version (rows) or `updatedAt` (tables, fields) was not sent (`version_required`)",
  ),
  409: json(errorBody, "Someone changed it since you read it (`version_conflict`)"),
};
const INVALID = {
  422: json(errorBody, "A value or a name is not valid; the message names the full field key"),
};

/** Every agent key may use Databases: what it can see and do comes from the grants it has, not from a key scope. */
export const keyDatabaseIdentity: MiddlewareHandler<ApiEnv> = keyIdentity;

export function databaseRoutes(
  prefix: string,
  identify: MiddlewareHandler<ApiEnv>,
  documented: boolean,
): OpenAPIHono<ApiEnv> {
  const route = <const R extends Parameters<typeof routeWith>[2]>(r: R) =>
    routeWith(identify, documented, r);
  const p = (path: string): string => `${prefix}/databases${path}`;
  const tags = ["Databases"];
  const one = <S extends z.ZodType>(name: string, schema: S, description: string) =>
    json(z.object({ [name]: schema }) as z.ZodObject<Record<string, S>>, description);

  return new OpenAPIHono<ApiEnv>({ defaultHook: invalidRequest })
    // --- Databases ---------------------------------------------------------------------------------------------------
    .openapi(
      route({
        method: "get",
        path: p(""),
        tags,
        summary: "The databases you can see",
        description: "Each database has its own D1 database. `role` is what you may do on it.",
        request: { query: databaseListQuery },
        responses: {
          200: json(
            z.object({ databases: z.array(databaseSchema.extend({ sharing: sharingSchema })) }),
            "Databases you can see",
          ),
        },
      }),
      async (c) =>
        c.json(
          {
            databases: await withSharing(
              "database",
              who(c).workspaceId,
              await listDatabases(who(c), { archived: yes(c.req.valid("query").archived) }),
            ),
          },
          200,
        ),
    )
    .openapi(
      route({
        method: "post",
        path: p(""),
        tags,
        summary: "Create a database",
        description:
          "Creates the database, its own D1 database and you as its Owner. A personal database starts private to you; with `teamId` it belongs to that team. If storage cannot be created right now the database exists with `storage: failed`; retry with `POST /databases/{id}/provision` (never creates a second one).",
        request: { body: body(databaseInput) },
        responses: { 201: one("database", databaseSchema, "The new database"), ...INVALID },
      }),
      async (c) => c.json({ database: await createDatabase(who(c), c.req.valid("json")) }, 201),
    )
    .openapi(
      route({
        method: "get",
        path: p("/navigation"),
        tags,
        summary: "List active table keys and labels across visible databases",
        description:
          "In database ID order. A ready database with no tables is empty. If storage is unavailable, retry just that database with databaseId. Hidden and archived databases are omitted and return 404 on direct retry. Read fields separately with the tables endpoint.",
        request: { query: navigationQuery },
        responses: {
          200: json(navigationSchema, "Navigation page with per-database availability"),
        },
      }),
      async (c) => {
        const start = performance.now();
        const options = c.req.valid("query");
        if (options.databaseId && options.cursor) {
          throw new ApiProblem(400, "invalid_request", "Use databaseId or cursor, not both");
        }
        const page = await navigationPage(who(c), options);
        c.header("Cache-Control", "private, no-store");
        c.header("Server-Timing", `navigation;dur=${(performance.now() - start).toFixed(1)}`);
        return c.json(page, 200);
      },
    )
    .openapi(
      route({
        method: "get",
        path: p("/{id}"),
        tags,
        summary: "One database you can see",
        request: { params: databaseParam },
        responses: { 200: one("database", databaseSchema, "The database") },
      }),
      async (c) => c.json({ database: await databaseInfo(who(c), c.req.valid("param").id) }, 200),
    )
    .openapi(
      route({
        method: "patch",
        path: p("/{id}"),
        tags,
        summary: "Rename or describe a database (Owner)",
        description: "The D1 database, the data and the sharing stay as they are.",
        request: { params: databaseParam, body: body(databaseUpdate) },
        responses: { 200: one("database", databaseSchema, "The database") },
      }),
      async (c) =>
        c.json(
          { database: await updateDatabase(who(c), c.req.valid("param").id, c.req.valid("json")) },
          200,
        ),
    )
    .openapi(
      route({
        method: "post",
        path: p("/{id}/archive"),
        tags,
        summary: "Archive a database (Owner)",
        description:
          "Archiving keeps every table, row and the history. An archived database leaves the default list.",
        request: { params: databaseParam },
        responses: { 200: one("database", databaseSchema, "The archived database") },
      }),
      async (c) =>
        c.json({ database: await archiveDatabase(who(c), c.req.valid("param").id) }, 200),
    )
    .openapi(
      route({
        method: "post",
        path: p("/{id}/provision"),
        tags,
        summary: "Retry creating the database's storage (Owner or Editor)",
        description:
          "Safe to repeat: every attempt uses the same D1 name, so there is never a second D1 database.",
        request: { params: databaseParam },
        responses: {
          200: one("database", databaseSchema, "The database, `storage: ready`"),
          ...NOT_READY,
        },
      }),
      async (c) => c.json({ database: await retryProvision(who(c), c.req.valid("param").id) }, 200),
    )
    .openapi(
      route({
        method: "get",
        path: p("/{id}/overview"),
        tags,
        summary: "Tables, row totals and per-table field and row counts",
        request: { params: databaseParam },
        responses: { 200: json(overviewSchema, "The overview"), ...NOT_READY },
      }),
      async (c) => c.json(await overview(who(c), c.req.valid("param").id), 200),
    )
    .openapi(
      route({
        method: "get",
        path: p("/{id}/usage"),
        tags,
        summary: "Storage used, available and the limit, with the time it was measured",
        description:
          "Measured from Cloudflare. When it cannot be measured the state says `unavailable` or `stale`; it is never shown as zero.",
        request: { params: databaseParam, query: usageQuery },
        responses: { 200: one("usage", usageSchema, "The measurement") },
      }),
      async (c) =>
        c.json(
          {
            usage: await usage(who(c), c.req.valid("param").id, {
              force: yes(c.req.valid("query").refresh),
            }),
          },
          200,
        ),
    )
    // --- Tables ------------------------------------------------------------------------------------------------------
    .openapi(
      route({
        method: "get",
        path: p("/{id}/tables"),
        tags,
        summary: "The tables of a database, with their fields",
        request: { params: databaseParam },
        responses: {
          200: json(z.object({ tables: z.array(tableSchema) }), "Tables"),
          ...NOT_READY,
        },
      }),
      async (c) => c.json({ tables: await listTables(who(c), c.req.valid("param").id) }, 200),
    )
    .openapi(
      route({
        method: "post",
        path: p("/{id}/tables"),
        tags,
        summary: "Create a table (Owner)",
        description:
          "Creates a real table. Initial fields are given as a bare `name` and a `type`; the column is `<name>__<type suffix>`.",
        request: { params: databaseParam, body: body(tableInput) },
        responses: { 201: one("table", tableSchema, "The table"), ...INVALID, ...NOT_READY },
      }),
      async (c) =>
        c.json(
          {
            table: await createTable(who(c), c.req.valid("param").id, c.req.valid("json") as never),
          },
          201,
        ),
    )
    .openapi(
      route({
        method: "get",
        path: p("/{id}/tables/{table}"),
        tags,
        summary: "One table with its fields",
        request: { params: tableParam },
        responses: { 200: one("table", tableSchema, "The table"), ...NOT_READY },
      }),
      async (c) =>
        c.json(
          { table: await getTable(who(c), c.req.valid("param").id, c.req.valid("param").table) },
          200,
        ),
    )
    .openapi(
      route({
        method: "patch",
        path: p("/{id}/tables/{table}"),
        tags,
        summary: "Change a table's label (Owner)",
        description:
          "The table key is its real name and does not change. Send the table's `updatedAt` as you read it (428 `version_required` when missing, 409 `version_conflict` when someone changed it since).",
        request: { params: tableParam, body: body(tableUpdate) },
        responses: { 200: one("table", tableSchema, "The table"), ...VERSION, ...NOT_READY },
      }),
      async (c) =>
        c.json(
          {
            table: await updateTable(
              who(c),
              c.req.valid("param").id,
              c.req.valid("param").table,
              c.req.valid("json"),
            ),
          },
          200,
        ),
    )
    .openapi(
      route({
        method: "post",
        path: p("/{id}/tables/{table}/archive"),
        tags,
        summary: "Archive a table (Owner)",
        description:
          "Keeps the rows and the history. Refused while another table's relation points at it (`table_in_use`).",
        request: { params: tableParam },
        responses: { 200: one("table", tableSchema, "The archived table"), ...NOT_READY },
      }),
      async (c) =>
        c.json(
          {
            table: await archiveTable(who(c), c.req.valid("param").id, c.req.valid("param").table),
          },
          200,
        ),
    )
    // --- Fields ------------------------------------------------------------------------------------------------------
    .openapi(
      route({
        method: "get",
        path: p("/{id}/tables/{table}/fields"),
        tags,
        summary: "The fields of a table",
        request: {
          params: tableParam,
          query: z.object({ archived: z.enum(["true", "false", "1", "0"]).optional() }),
        },
        responses: {
          200: json(z.object({ fields: z.array(fieldSchema) }), "Fields"),
          ...NOT_READY,
        },
      }),
      async (c) =>
        c.json(
          {
            fields: await listFields(who(c), c.req.valid("param").id, c.req.valid("param").table, {
              archived: yes(c.req.valid("query").archived),
            }),
          },
          200,
        ),
    )
    .openapi(
      route({
        method: "post",
        path: p("/{id}/tables/{table}/fields"),
        tags,
        summary: "Add a field (Owner)",
        description:
          "Send the bare `name` and the `type` separately; the result's `key` is `<name>__<suffix>` (for example `contact_email` + `email` gives `contact_email__email`). A name that already contains a type suffix is refused. Adding a required field to a table that has rows needs a `default` (409 `field_needs_default`).",
        request: { params: tableParam, body: body(fieldInput) },
        responses: { 201: one("field", fieldSchema, "The field"), ...INVALID, ...NOT_READY },
      }),
      async (c) =>
        c.json(
          {
            field: await addField(
              who(c),
              c.req.valid("param").id,
              c.req.valid("param").table,
              c.req.valid("json") as never,
            ),
          },
          201,
        ),
    )
    .openapi(
      route({
        method: "get",
        path: p("/{id}/tables/{table}/fields/{field}"),
        tags,
        summary: "One field, by its full key",
        request: { params: fieldParam },
        responses: { 200: one("field", fieldSchema, "The field"), ...NOT_READY },
      }),
      async (c) =>
        c.json(
          {
            field: await getField(
              who(c),
              c.req.valid("param").id,
              c.req.valid("param").table,
              c.req.valid("param").field,
            ),
          },
          200,
        ),
    )
    .openapi(
      route({
        method: "patch",
        path: p("/{id}/tables/{table}/fields/{field}"),
        tags,
        summary: "Change a field: label, name, type, required, default, settings (Owner)",
        description:
          "Changing the name or the type changes the full key. The response says how many rows are affected and which values cannot be converted; with `preview` nothing changes, otherwise the change is atomic (all rows or none). Send the field's `updatedAt` as you read it (not needed with `preview`): 428 `version_required` when missing, 409 `version_conflict` when someone changed it since. A conflict with a concurrent schema change answers 409 `schema_changed`.",
        request: { params: fieldParam, body: body(fieldUpdate) },
        responses: {
          200: json(fieldUpdateSchema, "The field and the impact"),
          ...INVALID,
          ...VERSION,
          ...NOT_READY,
        },
      }),
      async (c) =>
        c.json(
          (await updateField(
            who(c),
            c.req.valid("param").id,
            c.req.valid("param").table,
            c.req.valid("param").field,
            c.req.valid("json") as never,
          )) as never,
          200,
        ),
    )
    .openapi(
      route({
        method: "post",
        path: p("/{id}/tables/{table}/fields/{field}/archive"),
        tags,
        summary: "Archive a field (Owner)",
        description: "The values stay in the table; the field leaves rows and listings.",
        request: { params: fieldParam },
        responses: { 200: one("field", fieldSchema, "The archived field"), ...NOT_READY },
      }),
      async (c) =>
        c.json(
          {
            field: await archiveField(
              who(c),
              c.req.valid("param").id,
              c.req.valid("param").table,
              c.req.valid("param").field,
            ),
          },
          200,
        ),
    )
    // --- Rows --------------------------------------------------------------------------------------------------------
    .openapi(
      route({
        method: "get",
        path: p("/{id}/tables/{table}/rows"),
        tags,
        summary: "Rows of a table: paging, search, sorting, filters",
        description:
          "Server-side and cursor-based: pass `next` as `cursor`. Keys in `sort`, `filter` and `fields` are full field keys.",
        request: { params: tableParam, query: rowsQuery },
        responses: { 200: json(rowsSchema, "A page of rows"), ...INVALID, ...NOT_READY },
      }),
      async (c) => {
        const q = c.req.valid("query");
        return c.json(
          (await listRows(who(c), c.req.valid("param").id, c.req.valid("param").table, {
            limit: q.limit,
            cursor: q.cursor,
            q: q.q,
            sort: q.sort,
            filter: list(q.filter),
            fields: q.fields?.split(",").filter(Boolean),
            archived: yes(q.archived),
          })) as never,
          200,
        );
      },
    )
    .openapi(
      route({
        method: "post",
        path: p("/{id}/tables/{table}/rows"),
        tags,
        summary: "Add a row (Editor)",
        description:
          '`data` is keyed by full field keys, like `{"contact_email__email": "orders@example.com", "units__integer": 12}`. Bare names, unknown fields and a wrong type suffix are refused with an error that names the key.',
        request: { params: tableParam, body: body(rowInput) },
        responses: { 201: one("row", rowSchema, "The row"), ...INVALID, ...NOT_READY },
      }),
      async (c) =>
        c.json(
          {
            row: (await addRow(
              who(c),
              c.req.valid("param").id,
              c.req.valid("param").table,
              c.req.valid("json"),
            )) as never,
          },
          201,
        ),
    )
    .openapi(
      route({
        method: "get",
        path: p("/{id}/tables/{table}/rows/{row}"),
        tags,
        summary: "One row",
        request: { params: rowParam },
        responses: { 200: one("row", rowSchema, "The row"), ...NOT_READY },
      }),
      async (c) =>
        c.json(
          {
            row: (await getRow(
              who(c),
              c.req.valid("param").id,
              c.req.valid("param").table,
              c.req.valid("param").row,
            )) as never,
          },
          200,
        ),
    )
    .openapi(
      route({
        method: "patch",
        path: p("/{id}/tables/{table}/rows/{row}"),
        tags,
        summary: "Change a row (Editor)",
        description:
          "Only the keys in `data` change. `version` is required: send the version you read. A missing version answers 428 `version_required` and a version that is no longer current 409 `version_conflict`, so an update never replaces a newer edit. Read the row again and apply your change to it.",
        request: { params: rowParam, body: body(rowPatch) },
        responses: { 200: one("row", rowSchema, "The row"), ...INVALID, ...VERSION, ...NOT_READY },
      }),
      async (c) =>
        c.json(
          {
            row: (await updateRow(
              who(c),
              c.req.valid("param").id,
              c.req.valid("param").table,
              c.req.valid("param").row,
              c.req.valid("json"),
            )) as never,
          },
          200,
        ),
    )
    .openapi(
      route({
        method: "post",
        path: p("/{id}/tables/{table}/rows/{row}/archive"),
        tags,
        summary: "Archive a row (Editor)",
        description: "Keeps the row, its references and its timeline; it leaves the default list.",
        request: { params: rowParam },
        responses: { 200: one("row", rowSchema, "The row"), ...NOT_READY },
      }),
      async (c) =>
        c.json(
          {
            row: (await archiveRow(
              who(c),
              c.req.valid("param").id,
              c.req.valid("param").table,
              c.req.valid("param").row,
            )) as never,
          },
          200,
        ),
    )
    // --- Timeline and comments ---------------------------------------------------------------------------------------
    .openapi(
      route({
        method: "get",
        path: p("/{id}/tables/{table}/rows/{row}/timeline"),
        tags,
        summary: "A row's comments and activity",
        description:
          "`filter` is `all`, `comments` or `activity`; the counts cover all three. Activity is written by the service in the same transaction as the change and cannot be edited.",
        request: { params: rowParam, query: timelineQuery },
        responses: { 200: json(timelineSchema, "A page of entries, oldest first"), ...NOT_READY },
      }),
      async (c) =>
        c.json(
          (await timeline(
            who(c),
            c.req.valid("param").id,
            c.req.valid("param").table,
            c.req.valid("param").row,
            c.req.valid("query"),
          )) as never,
          200,
        ),
    )
    .openapi(
      route({
        method: "post",
        path: p("/{id}/tables/{table}/rows/{row}/comments"),
        tags,
        summary: "Comment on a row (Commenter)",
        request: { params: rowParam, body: body(commentInput) },
        responses: { 201: one("comment", commentSchema, "The comment"), ...INVALID, ...NOT_READY },
      }),
      async (c) =>
        c.json(
          {
            comment: await addComment(
              who(c),
              c.req.valid("param").id,
              c.req.valid("param").table,
              c.req.valid("param").row,
              c.req.valid("json"),
            ),
          },
          201,
        ),
    )
    .openapi(
      route({
        method: "get",
        path: p("/{id}/comments/{commentId}"),
        tags,
        summary: "One comment",
        request: { params: commentParam },
        responses: { 200: one("comment", commentSchema, "The comment"), ...NOT_READY },
      }),
      async (c) =>
        c.json(
          {
            comment: await getComment(
              who(c),
              c.req.valid("param").id,
              c.req.valid("param").commentId,
            ),
          },
          200,
        ),
    )
    .openapi(
      route({
        method: "patch",
        path: p("/{id}/comments/{commentId}"),
        tags,
        summary: "Edit your own comment",
        request: { params: commentParam, body: body(commentInput) },
        responses: { 200: one("comment", commentSchema, "The comment"), ...INVALID, ...NOT_READY },
      }),
      async (c) =>
        c.json(
          {
            comment: await editComment(
              who(c),
              c.req.valid("param").id,
              c.req.valid("param").commentId,
              c.req.valid("json"),
            ),
          },
          200,
        ),
    )
    .openapi(
      route({
        method: "delete",
        path: p("/{id}/comments/{commentId}"),
        tags,
        summary: "Remove a comment (its author, or an Owner)",
        description: "The text disappears; an activity entry records who removed it.",
        request: { params: commentParam },
        responses: {
          200: json(z.object({ id: z.string(), removed: z.literal(true) }), "Removed"),
          ...NOT_READY,
        },
      }),
      async (c) =>
        c.json(
          await removeComment(who(c), c.req.valid("param").id, c.req.valid("param").commentId),
          200,
        ),
    )
    // --- Sharing -----------------------------------------------------------------------------------------------------
    .openapi(
      route({
        method: "get",
        path: p("/{id}/grants"),
        tags,
        summary: "Who has access to a database (Owner)",
        request: { params: databaseParam },
        responses: { 200: json(z.object({ grants: z.array(grantSchema) }), "Every grant") },
      }),
      async (c) => c.json({ grants: await listGrants(who(c), c.req.valid("param").id) }, 200),
    )
    .openapi(
      route({
        method: "post",
        path: p("/{id}/grants"),
        tags,
        summary: "Give an agent, a team or All Agents a role, or change it (Owner)",
        description:
          "Roles: viewer, commenter, editor, owner. Only agents and teams of this workspace. An agent with several grants gets the highest role. Changes apply from the next request.",
        request: { params: databaseParam, body: body(grantInput) },
        responses: { 200: one("grant", grantSchema, "The grant"), ...INVALID },
      }),
      async (c) =>
        c.json(
          { grant: await putGrant(who(c), c.req.valid("param").id, c.req.valid("json")) },
          200,
        ),
    )
    .openapi(
      route({
        method: "patch",
        path: p("/{id}/grants/{grantId}"),
        tags,
        summary: "Change the role of a grant (Owner)",
        description: "The last Owner cannot be demoted (409 `last_owner`).",
        request: { params: grantParam, body: body(grantUpdate) },
        responses: { 200: one("grant", grantSchema, "The grant"), ...INVALID },
      }),
      async (c) =>
        c.json(
          {
            grant: await updateGrant(
              who(c),
              c.req.valid("param").id,
              c.req.valid("param").grantId,
              c.req.valid("json"),
            ),
          },
          200,
        ),
    )
    .openapi(
      route({
        method: "delete",
        path: p("/{id}/grants/{grantId}"),
        tags,
        summary: "Remove a grant (Owner)",
        description:
          "Other grants of the same agent, such as through a team, stay. The last Owner cannot be removed.",
        request: { params: grantParam },
        responses: { 200: json(z.object({ id: z.string(), revoked: z.literal(true) }), "Removed") },
      }),
      async (c) =>
        c.json(
          await revokeGrant(who(c), c.req.valid("param").id, c.req.valid("param").grantId),
          200,
        ),
    )
    .openapi(
      route({
        method: "get",
        path: p("/{id}/candidates"),
        tags,
        summary: "Agents and teams the Owner can share with (Owner)",
        request: { params: databaseParam },
        responses: {
          200: json(
            candidatesSchema,
            "Active agents, All Agents (first) and the active teams the Owner belongs to",
          ),
        },
      }),
      async (c) => c.json(await candidates(who(c), c.req.valid("param").id), 200),
    );
}
