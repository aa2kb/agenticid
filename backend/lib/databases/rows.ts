/**
 * Rows: real rows of the real table, addressed by full field keys (`units__integer`). Every write is one D1 transaction
 * that changes the row, keeps its place in `record_refs` and appends its entry to `record_timeline`.
 */
import { agents } from "@schema";
import { and, eq, inArray } from "void/db";

import { LIMITS, parseFullName, parseValue, showValue } from "@/lib/databases/fields";
import type { FieldDef, Shown } from "@/lib/databases/fields";
import { jsonObject } from "@/lib/json-object";
import { db } from "@/server/database";

import { cursorText } from "../api/cursor-text";
import { ApiProblem, notFound } from "../api/problem";
import { newId } from "../ids";
import { need, openDatabase, rolesFor } from "./access";
import type { Who } from "./access";
import { activeTable, invalid, loadCatalog, presentTable, run } from "./catalog";
import type { Catalog, TableDef } from "./catalog";
import { checkCapacity, ready, recordEvent } from "./databases";
import type { Ready } from "./databases";
import { ident, likePattern } from "./sqlgen";
import type { Row, Statement } from "./store";

export type ApiRow = {
  id: string;
  version: number;
  createdAt: number;
  updatedAt: number;
  createdBy: string;
  updatedBy: string;
  archivedAt: number | null;
  data: Record<string, Shown>;
};

const num = (v: unknown): number => Number(v);

const toApiRow = (table: TableDef, row: Row, only?: Set<string>): ApiRow => {
  const data: Record<string, Shown> = {};
  for (const f of table.fields) {
    if (!f.archived && (!only || only.has(f.key)) && f.key in row) {
      data[f.key] = showValue(f, row[f.key]);
    }
  }
  return {
    id: String(row.id),
    version: num(row.version),
    createdAt: num(row.created_at),
    updatedAt: num(row.updated_at),
    createdBy: String(row.created_by),
    updatedBy: String(row.updated_by),
    archivedAt: row.archived_at === null ? null : num(row.archived_at),
    data,
  };
};

/** The field a key names, or the error that tells the caller which key to use. */
function resolveKey(table: TableDef, key: string): FieldDef {
  const field = table.fields.find((f) => f.key === key && !f.archived);
  if (field) return field;
  const parsed = parseFullName(key);
  if (!parsed) {
    const bare = table.fields.find((f) => f.name === key && !f.archived);
    if (bare) {
      throw invalid(
        `${key}: use the full key ${bare.key}. Row data is keyed by <name>__<type>`,
        "invalid_field_key",
      );
    }
    throw invalid(
      `${key}: not a field of ${table.key}. Keys look like contact_email__email`,
      "invalid_field_key",
    );
  }
  const sameName = table.fields.find((f) => f.name === parsed.name && !f.archived);
  if (sameName) {
    throw invalid(
      `${key}: the field ${parsed.name} is of type ${sameName.type}; its key is ${sameName.key}`,
      "invalid_field_key",
    );
  }
  throw invalid(`${key}: ${table.key} has no field "${parsed.name}"`, "invalid_field_key");
}

type Prepared = { values: Map<string, string | number | null>; shown: Map<string, Shown> };

/** Validates the values a request sends: field by field, with the full key in each message. */
function prepare(table: TableDef, data: Record<string, unknown>, creating: boolean): Prepared {
  const values = new Map<string, string | number | null>();
  const shown = new Map<string, Shown>();
  for (const [key, raw] of Object.entries(data)) {
    const field = resolveKey(table, key);
    if (raw === undefined) continue;
    const parsed = parseValue(field, raw);
    if (!parsed.ok) throw invalid(`${key}: ${parsed.message}`, "invalid_value");
    values.set(key, parsed.stored);
    shown.set(key, showValue(field, parsed.stored));
  }
  if (creating) {
    for (const f of table.fields) {
      if (!f.archived && f.required && f.default === null && !values.has(f.key)) {
        throw invalid(`${f.key}: is required`, "invalid_value");
      }
    }
  }
  return { values, shown };
}

/** Checks the values that depend on other data: agents exist and have access, related rows exist. */
async function checkReferences(
  who: Who,
  r: Ready,
  table: TableDef,
  prepared: Prepared,
): Promise<void> {
  const people = new Map<string, string>();
  const relations = new Map<string, { table: string; id: string }>();
  for (const [key, value] of prepared.values) {
    if (value === null) continue;
    const field = table.fields.find((f) => f.key === key)!;
    if (field.type === "person") people.set(key, String(value));
    if (field.type === "relation") {
      relations.set(key, { table: field.settings.table!, id: String(value) });
    }
  }
  if (people.size > 0) {
    const ids = [...new Set(people.values())];
    const found = await db
      .select({ id: agents.id })
      .from(agents)
      .where(
        and(
          eq(agents.workspaceId, who.workspaceId),
          eq(agents.status, "active"),
          inArray(agents.id, ids),
        ),
      );
    const known = new Set(found.map((a) => a.id));
    for (const [key, id] of people) {
      if (!known.has(id)) {
        throw invalid(`${key}: ${id} is not an active agent of this workspace`, "invalid_value");
      }
    }
    // Eligible means able to open this database: a role on it, as the person field's scope.
    const roles = await Promise.all(
      ids.map(
        async (id) =>
          [
            id,
            (
              await rolesFor({ workspaceId: who.workspaceId, agentId: id }, [r.opened.database])
            ).get(r.opened.database.id),
          ] as const,
      ),
    );
    const allowed = new Set(roles.filter(([, role]) => role).map(([id]) => id));
    for (const [key, id] of people) {
      if (!allowed.has(id)) {
        throw invalid(
          `${key}: ${id} has no access to this database, so it cannot be named here. Share the database with it first`,
          "invalid_value",
        );
      }
    }
  }
  for (const [key, rel] of relations) {
    const target =
      r.opened &&
      (
        await run(r, [
          {
            sql: `SELECT 1 AS ok FROM ${ident(rel.table)} WHERE "id" = ? AND "archived_at" IS NULL`,
            params: [rel.id],
          },
        ])
      )[0]!;
    if (target.length === 0) {
      throw invalid(`${key}: no row ${rel.id} in ${rel.table}`, "invalid_value");
    }
  }
}

const changesOf = (shown: Map<string, Shown>, before?: Row, table?: TableDef) =>
  [...shown].map(([key, to]) => ({
    key,
    from:
      before && table
        ? showValue(
            table.fields.find((f) => f.key === key)!,
            before[key],
          )
        : null,
    to,
  }));

const activityInsert = (
  recordRefId: string,
  action: string,
  who: Who,
  changes: unknown,
  at: number,
): Statement => ({
  sql: `INSERT INTO "record_timeline" ("id", "record_ref_id", "kind", "action", "actor_type", "actor_id", "body", "changes_json", "created_at") VALUES (?, ?, 'activity', ?, 'agent', ?, '', ?, ?)`,
  params: [newId("tl"), recordRefId, action, who.agentId, JSON.stringify(changes), at],
});

export async function addRow(
  who: Who,
  databaseId: string,
  tableKey: string,
  input: { data: Record<string, unknown> },
): Promise<ApiRow> {
  const opened = await openDatabase(who, databaseId);
  need(opened.role, "editor", "Adding rows");
  const r = await ready(opened);
  await checkCapacity(opened.instance);
  const table = activeTable(await loadCatalog(r), tableKey);
  const prepared = prepare(table, input.data, true);
  await checkReferences(who, r, table, prepared);
  const id = newId("rec");
  const refId = newId("rr");
  const at = Date.now();
  const columns = [
    "id",
    "created_at",
    "updated_at",
    "created_by",
    "updated_by",
    ...prepared.values.keys(),
  ];
  const params = [id, at, at, who.agentId, who.agentId, ...prepared.values.values()];
  const results = await run(r, [
    {
      sql: `INSERT INTO ${ident(tableKey)} (${columns.map(ident).join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`,
      params,
    },
    {
      sql: `INSERT INTO "record_refs" ("id", "table_key", "row_id", "created_at") VALUES (?, ?, ?, ?)`,
      params: [refId, tableKey, id, at],
    },
    activityInsert(refId, "row.created", who, changesOf(prepared.shown), at),
    { sql: `SELECT * FROM ${ident(tableKey)} WHERE "id" = ?`, params: [id] },
  ]);
  await recordEvent(who, { databaseId, action: "row.created", tableKey, recordId: id });
  return toApiRow(table, results[3]![0]!);
}

async function loadRow(r: Ready, table: TableDef, rowId: string): Promise<Row> {
  const [row] = (
    await run(r, [{ sql: `SELECT * FROM ${ident(table.key)} WHERE "id" = ?`, params: [rowId] }])
  )[0]!;
  if (!row) throw notFound();
  return row;
}

/** A small group from one table. Check current grants and live fields before reading any row. */
export async function rowsForItems(who: Who, databaseId: string, tableKey: string, ids: string[]) {
  const opened = await openDatabase(who, databaseId);
  const r = await ready(opened);
  const table = activeTable(await loadCatalog(r), tableKey);
  const [rows] = await run(r, [
    {
      sql: `SELECT * FROM ${ident(table.key)} WHERE "id" IN (${ids.map(() => "?").join(", ")})`,
      params: ids,
    },
  ]);
  return {
    d: { id: databaseId, name: opened.database.name, role: opened.role },
    t: presentTable(table),
    rows: new Map(rows!.map((row) => [String(row.id), toApiRow(table, row)])),
  };
}

export async function getRow(
  who: Who,
  databaseId: string,
  tableKey: string,
  rowId: string,
): Promise<ApiRow> {
  const r = await ready(await openDatabase(who, databaseId));
  const table = activeTable(await loadCatalog(r), tableKey);
  return toApiRow(table, await loadRow(r, table, rowId));
}

export async function updateRow(
  who: Who,
  databaseId: string,
  tableKey: string,
  rowId: string,
  input: { data: Record<string, unknown>; version?: number | undefined },
): Promise<ApiRow> {
  const opened = await openDatabase(who, databaseId);
  need(opened.role, "editor", "Changing rows");
  const r = await ready(opened);
  await checkCapacity(opened.instance);
  const table = activeTable(await loadCatalog(r), tableKey);
  const prepared = prepare(table, input.data, false);
  if (prepared.values.size === 0) {
    throw invalid("data: send at least one field to change", "invalid_input");
  }
  const before = await loadRow(r, table, rowId);
  if (before.archived_at !== null) {
    throw new ApiProblem(409, "row_archived", "This row is archived");
  }
  // Never an overwrite by default: the caller says which version it saw (the same rule for the console, API and CLI).
  if (input.version === undefined) {
    throw new ApiProblem(
      428,
      "version_required",
      `Send the row's version (read it first: it is ${num(before.version)} now), so this change never replaces a newer edit`,
    );
  }
  const expected = input.version;
  if (num(before.version) !== expected) {
    throw new ApiProblem(
      409,
      "version_conflict",
      `Someone changed this row (it is now at version ${num(before.version)}). Reload it and apply your change again`,
    );
  }
  // Only the values that differ are written and logged.
  for (const key of prepared.values.keys()) {
    if (before[key] === prepared.values.get(key)) {
      prepared.values.delete(key);
      prepared.shown.delete(key);
    }
  }
  if (prepared.values.size === 0) return toApiRow(table, before);
  await checkReferences(who, r, table, prepared);
  const refs = await run(r, [
    {
      sql: `SELECT "id" FROM "record_refs" WHERE "table_key" = ? AND "row_id" = ?`,
      params: [tableKey, rowId],
    },
  ]);
  const refId = String(refs[0]![0]!.id);
  const at = Date.now();
  const keys = [...prepared.values.keys()];
  const results = await run(r, [
    {
      sql: `UPDATE ${ident(tableKey)} SET ${keys.map((k) => `${ident(k)} = ?`).join(", ")}, "updated_at" = ?, "updated_by" = ?, "version" = "version" + 1 WHERE "id" = ? AND "version" = ? AND "archived_at" IS NULL RETURNING "id"`,
      params: [...keys.map((k) => prepared.values.get(k)!), at, who.agentId, rowId, expected],
    },
    {
      sql: `INSERT INTO "record_timeline" ("id", "record_ref_id", "kind", "action", "actor_type", "actor_id", "body", "changes_json", "created_at") SELECT ?, ?, 'activity', 'row.updated', 'agent', ?, '', ?, ? WHERE EXISTS (SELECT 1 FROM ${ident(tableKey)} WHERE "id" = ? AND "version" = ? AND "updated_at" = ? AND "updated_by" = ?)`,
      params: [
        newId("tl"),
        refId,
        who.agentId,
        JSON.stringify(changesOf(prepared.shown, before, table)),
        at,
        rowId,
        expected + 1,
        at,
        who.agentId,
      ],
    },
    { sql: `SELECT * FROM ${ident(tableKey)} WHERE "id" = ?`, params: [rowId] },
  ]);
  if (results[0]!.length === 0) {
    throw new ApiProblem(
      409,
      "version_conflict",
      "Someone changed this row at the same moment. Reload it and apply your change again",
    );
  }
  await recordEvent(who, { databaseId, action: "row.updated", tableKey, recordId: rowId });
  return toApiRow(table, results[2]![0]!);
}

/** Archiving keeps the row, its references and its history; it only leaves the default list. */
export async function archiveRow(
  who: Who,
  databaseId: string,
  tableKey: string,
  rowId: string,
): Promise<ApiRow> {
  const opened = await openDatabase(who, databaseId);
  need(opened.role, "editor", "Archiving rows");
  const r = await ready(opened);
  const table = activeTable(await loadCatalog(r), tableKey);
  const before = await loadRow(r, table, rowId);
  if (before.archived_at !== null) return toApiRow(table, before);
  const refs = await run(r, [
    {
      sql: `SELECT "id" FROM "record_refs" WHERE "table_key" = ? AND "row_id" = ?`,
      params: [tableKey, rowId],
    },
  ]);
  const at = Date.now();
  const results = await run(r, [
    {
      sql: `UPDATE ${ident(tableKey)} SET "archived_at" = ?, "updated_at" = ?, "updated_by" = ?, "version" = "version" + 1 WHERE "id" = ? AND "archived_at" IS NULL`,
      params: [at, at, who.agentId, rowId],
    },
    activityInsert(String(refs[0]![0]!.id), "row.archived", who, [], at),
    { sql: `SELECT * FROM ${ident(tableKey)} WHERE "id" = ?`, params: [rowId] },
  ]);
  await recordEvent(who, { databaseId, action: "row.archived", tableKey, recordId: rowId });
  return toApiRow(table, results[2]![0]!);
}

// --- Listing: search, filters, sorting, paging --------------------------------------------------------------------------

export type RowQuery = {
  limit?: number | undefined;
  cursor?: string | undefined;
  q?: string | undefined;
  sort?: string | undefined;
  filter?: string[] | undefined;
  fields?: string[] | undefined;
  archived?: boolean | undefined;
  ids?: string[] | undefined;
};
export type RowPage = {
  rows: ApiRow[];
  next: string | null;
  total: number | null;
  labels: Record<string, Record<string, string>>;
};

const OPS = ["eq", "neq", "gt", "gte", "lt", "lte", "contains", "in", "empty", "notempty"] as const;
type Op = (typeof OPS)[number];
const SQL_OP: Record<string, string> = {
  eq: "=",
  neq: "<>",
  gt: ">",
  gte: ">=",
  lt: "<",
  lte: "<=",
};
const SYSTEM_SORT: ReadonlySet<string> = new Set(["created_at", "updated_at"]);

/** A filter value typed as text (a query string) becomes the JSON value the field takes. */
function filterValue(field: FieldDef, text: string): string | number | null {
  const raw: unknown =
    field.type === "integer"
      ? Number(text)
      : field.type === "checkbox"
        ? text === "true" || (text === "false" ? false : text)
        : text;
  const parsed = parseValue({ ...field, required: false }, raw);
  if (!parsed.ok) throw invalid(`filter ${field.key}: ${parsed.message}`, "invalid_filter");
  return parsed.stored;
}

function parseFilter(
  table: TableDef,
  text: string,
): { sql: string; params: (string | number | null)[] } {
  const first = text.indexOf(":");
  if (first < 1) {
    throw invalid(
      `filter "${text}": write it as <field>:<operator>[:<value>], like status__select:eq:open`,
      "invalid_filter",
    );
  }
  const key = text.slice(0, first);
  const rest = text.slice(first + 1);
  const second = rest.indexOf(":");
  const op = (second === -1 ? rest : rest.slice(0, second)) as Op;
  const value = second === -1 ? "" : rest.slice(second + 1);
  if (!OPS.includes(op)) {
    throw invalid(`filter "${text}": operator must be one of ${OPS.join(", ")}`, "invalid_filter");
  }
  const field = key === "id" ? null : resolveKey(table, key);
  const col = ident(field ? field.key : "id");
  if (op === "empty") return { sql: `${col} IS NULL`, params: [] };
  if (op === "notempty") return { sql: `${col} IS NOT NULL`, params: [] };
  if (!field) {
    if (op === "eq") return { sql: `${col} = ?`, params: [value] };
    if (op === "in") {
      return {
        sql: `${col} IN (${value
          .split(",")
          .map(() => "?")
          .join(", ")})`,
        params: value.split(","),
      };
    }
    throw invalid(`filter "${text}": id supports eq and in`, "invalid_filter");
  }
  if (op === "contains") {
    if (!["short_text", "long_text", "email", "phone", "url"].includes(field.type)) {
      throw invalid(`filter ${field.key}: contains works on text fields`, "invalid_filter");
    }
    return { sql: `${col} LIKE ? ESCAPE '\\'`, params: [likePattern(value)] };
  }
  if (op === "in") {
    const parts = value.split(",").filter(Boolean);
    if (parts.length === 0) {
      throw invalid(`filter ${field.key}: in needs values separated by commas`, "invalid_filter");
    }
    return {
      sql: `${col} IN (${parts.map(() => "?").join(", ")})`,
      params: parts.map((p) => filterValue(field, p)),
    };
  }
  if (
    ["gt", "gte", "lt", "lte"].includes(op) &&
    ["checkbox", "single_select", "person", "relation"].includes(field.type)
  ) {
    throw invalid(
      `filter ${field.key}: ${op} does not apply to ${field.type} fields`,
      "invalid_filter",
    );
  }
  return { sql: `${col} ${SQL_OP[op]} ?`, params: [filterValue(field, value)] };
}

type Cursor = { s: string; d: "asc" | "desc"; v: string | number | null; id: string };
const encodeCursor = (c: Cursor): string => cursorText.encode(JSON.stringify(c));
function decodeCursor(text: string): Cursor {
  const c = jsonObject(cursorText.decode(text) ?? "") as Partial<Cursor>;
  if (typeof c.s === "string" && (c.d === "asc" || c.d === "desc") && typeof c.id === "string") {
    return c as Cursor;
  }
  throw new ApiProblem(400, "invalid_cursor", "The cursor is not valid. Start from the first page");
}

/** The label of a row when another table points at it: its first text field, else its id. */
const labelField = (table: TableDef): FieldDef | undefined =>
  table.fields.find((f) => !f.archived && (f.type === "short_text" || f.type === "email"));

export async function listRows(
  who: Who,
  databaseId: string,
  tableKey: string,
  query: RowQuery,
): Promise<RowPage> {
  const r = await ready(await openDatabase(who, databaseId));
  const catalog = await loadCatalog(r);
  const table = activeTable(catalog, tableKey);
  const limit = Math.min(Math.max(query.limit ?? LIMITS.pageDefault, 1), LIMITS.pageMax);
  const only = query.fields?.length
    ? new Set(query.fields.map((k) => resolveKey(table, k).key))
    : undefined;

  const where: string[] = [query.archived ? `"archived_at" IS NOT NULL` : `"archived_at" IS NULL`];
  const params: (string | number | null)[] = [];
  for (const f of query.filter ?? []) {
    const parsed = parseFilter(table, f);
    where.push(parsed.sql);
    params.push(...parsed.params);
  }
  if (query.ids?.length) {
    where.push(`"id" IN (${query.ids.map(() => "?").join(", ")})`);
    params.push(...query.ids);
  }
  const text = (query.q ?? "").trim().slice(0, 100);
  if (text) {
    const searchable = table.fields.filter(
      (f) => !f.archived && ["short_text", "long_text", "email", "phone", "url"].includes(f.type),
    );
    if (searchable.length > 0) {
      where.push(`(${searchable.map((f) => `${ident(f.key)} LIKE ? ESCAPE '\\'`).join(" OR ")})`);
      params.push(...searchable.map(() => likePattern(text)));
    }
  }

  const sortRaw = query.sort ?? "created_at";
  const dir: "asc" | "desc" = sortRaw.startsWith("-") ? "desc" : "asc";
  const sortKey = sortRaw.replace(/^[-+]/, "");
  const sortColumn = SYSTEM_SORT.has(sortKey) ? sortKey : resolveKey(table, sortKey).key;
  const col = ident(sortColumn);
  const cmp = dir === "asc" ? ">" : "<";
  const totalSql = `SELECT COUNT(*) AS n FROM ${ident(tableKey)} WHERE ${where.join(" AND ")}`;
  const totalParams = [...params];

  let first = true;
  if (query.cursor) {
    first = false;
    const c = decodeCursor(query.cursor);
    if (c.s !== sortColumn || c.d !== dir) {
      throw new ApiProblem(
        400,
        "invalid_cursor",
        "The cursor belongs to a different sort. Start from the first page",
      );
    }
    // Rows come as: values ascending (or descending), then rows without a value, each group ordered by id.
    if (c.v === null) {
      where.push(`${col} IS NULL AND "id" ${cmp} ?`);
      params.push(c.id);
    } else {
      where.push(
        `((${col} IS NOT NULL AND (${col} ${cmp} ? OR (${col} = ? AND "id" ${cmp} ?))) OR ${col} IS NULL)`,
      );
      params.push(c.v, c.v, c.id);
    }
  }
  const selected = only
    ? [
        "id",
        "created_at",
        "updated_at",
        "created_by",
        "updated_by",
        "archived_at",
        "version",
        ...only,
      ]
    : ["*"];
  if (only && !selected.includes(sortColumn)) selected.push(sortColumn);
  const select = `SELECT ${selected.map((s) => (s === "*" ? s : ident(s))).join(", ")} FROM ${ident(tableKey)} WHERE ${where.join(" AND ")} ORDER BY (${col} IS NULL) ASC, ${col} ${dir.toUpperCase()}, "id" ${dir.toUpperCase()} LIMIT ${limit + 1}`;
  const statements: Statement[] = [{ sql: select, params }];
  if (first) statements.push({ sql: totalSql, params: totalParams });
  const results = await run(r, statements);
  const rows = results[0]!;
  const page = rows.slice(0, limit);
  const last = page.at(-1);
  const next =
    rows.length > limit && last
      ? encodeCursor({ s: sortColumn, d: dir, v: last[sortColumn] ?? null, id: String(last.id) })
      : null;
  const apiRows = page.map((row) => toApiRow(table, row, only));
  return {
    rows: apiRows,
    next,
    total: first ? num(results[1]![0]!.n) : null,
    labels: await relationLabels(r, catalog, table, apiRows),
  };
}

/** For each relation field, the label of every row it points at on this page. */
async function relationLabels(
  r: Ready,
  catalog: Catalog,
  table: TableDef,
  rows: ApiRow[],
): Promise<RowPage["labels"]> {
  const out: RowPage["labels"] = {};
  const wanted = table.fields.filter((f) => !f.archived && f.type === "relation");
  const statements: Statement[] = [];
  const order: { key: string; label: FieldDef | undefined }[] = [];
  for (const f of wanted) {
    const ids = [
      ...new Set(
        rows.map((row) => row.data[f.key]).filter((v): v is string => typeof v === "string"),
      ),
    ];
    if (ids.length === 0) continue;
    const target = catalog.tables.find((t) => t.key === f.settings.table);
    if (!target) continue;
    const label = labelField(target);
    statements.push({
      sql: `SELECT "id"${label ? `, ${ident(label.key)} AS "label"` : ""} FROM ${ident(target.key)} WHERE "id" IN (${ids.map(() => "?").join(", ")})`,
      params: ids,
    });
    order.push({ key: f.key, label });
  }
  if (statements.length === 0) return out;
  const results = await run(r, statements);
  results.forEach((found, i) => {
    out[order[i]!.key] = Object.fromEntries(
      found.map((row) => [String(row.id), row.label ? String(row.label) : String(row.id)]),
    );
  });
  return out;
}
