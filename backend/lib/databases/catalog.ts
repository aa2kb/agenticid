/**
 * The catalog of a database: its tables and fields, kept in the database's own D1 (`_ag_tables`, `_ag_fields`) next to
 * the real tables they describe, and every change of the schema. A change is ONE transaction that alters the real
 * table and the catalog together, and carries a version guard so two changes made at the same moment cannot both win.
 */
import {
  FIELD_TYPES,
  LIMITS,
  SQL_TYPE,
  checkBareName,
  cleanSettings,
  fullName,
  labelFromName,
  parseValue,
  showDecimal,
  showValue,
} from "@/lib/databases/fields";
import type { FieldDef, FieldType, Settings, Shown } from "@/lib/databases/fields";

import { ApiProblem, notFound } from "../api/problem";
import { newId } from "../ids";
import { can, openDatabase } from "./access";
import type { Who } from "./access";
import { ready, recordEvent } from "./databases";
import type { Ready } from "./databases";
import {
  RESERVED_TABLE_KEYS,
  columnSql,
  createTableSql,
  ident,
  indexSql,
  rebuildStatements,
} from "./sqlgen";
import type { ColumnSpec } from "./sqlgen";
import { D1Error } from "./store";
import type { Row, Statement } from "./store";

export type TableDef = {
  key: string;
  label: string;
  position: number;
  archived: boolean;
  updatedAt?: number;
  fields: FieldDef[];
};
export type Catalog = { version: number; tables: TableDef[] };

export type FieldInput = {
  name: string;
  type: FieldType;
  label?: string;
  required?: boolean;
  default?: Shown;
  settings?: Record<string, unknown>;
};

const num = (v: unknown): number => Number(v);

export async function loadCatalog(r: Pick<Ready, "store" | "uuid">): Promise<Catalog> {
  const [meta, tables, fields] = await r.store.batch(r.uuid, [
    { sql: `SELECT "version" FROM "_ag_meta" WHERE "id" = 1` },
    { sql: `SELECT * FROM "_ag_tables" ORDER BY "position", "key"` },
    { sql: `SELECT * FROM "_ag_fields" ORDER BY "table_key", "position", "created_at"` },
  ]);
  const byTable = new Map<string, FieldDef[]>();
  for (const f of fields!) {
    const type = f.type as FieldType;
    const def: FieldDef = {
      id: String(f.id),
      name: String(f.name),
      type,
      key: fullName(String(f.name), type),
      label: String(f.label),
      required: num(f.required) === 1,
      default: f.default_json ? (JSON.parse(String(f.default_json)) as Shown) : null,
      settings: JSON.parse(String(f.settings_json)) as Settings,
      position: num(f.position),
      archived: f.archived_at !== null,
      updatedAt: num(f.updated_at),
    };
    byTable.set(String(f.table_key), [...(byTable.get(String(f.table_key)) ?? []), def]);
  }
  return {
    version: num(meta![0]?.version ?? 1),
    tables: tables!.map((t) => ({
      key: String(t.key),
      label: String(t.label),
      position: num(t.position),
      archived: t.archived_at !== null,
      updatedAt: num(t.updated_at),
      fields: byTable.get(String(t.key)) ?? [],
    })),
  };
}

export const activeTable = (catalog: Catalog, key: string): TableDef => {
  const table = catalog.tables.find((t) => t.key === key && !t.archived);
  if (!table) throw notFound();
  return table;
};

/** A field as the API shows it: a decimal's min and max are written as decimals. */
export function presentField(f: FieldDef) {
  const settings: Record<string, unknown> = { ...f.settings };
  if (f.type === "decimal") {
    for (const k of ["min", "max"] as const) {
      if (f.settings[k] !== undefined) {
        settings[k] = showDecimal(f.settings[k], f.settings.scale ?? 2);
      }
    }
  }
  return {
    id: f.id,
    name: f.name,
    type: f.type,
    key: f.key,
    label: f.label,
    required: f.required,
    default: f.default,
    settings,
    position: f.position,
    archived: f.archived,
    updatedAt: f.updatedAt ?? 0,
  };
}
export type ApiField = ReturnType<typeof presentField>;

export const presentTable = (t: TableDef) => ({
  key: t.key,
  label: t.label,
  position: t.position,
  archived: t.archived,
  updatedAt: t.updatedAt ?? 0,
  fields: t.fields.map(presentField),
});
export type ApiTable = ReturnType<typeof presentTable>;

const storedDefault = (
  f: Pick<FieldDef, "type" | "settings" | "default">,
): string | number | null => {
  if (f.default === null) return null;
  const parsed = parseValue({ type: f.type, settings: f.settings, required: false }, f.default);
  return parsed.ok ? parsed.stored : null;
};

export const specOf = (f: FieldDef): ColumnSpec => ({
  key: f.key,
  type: f.type,
  required: f.required,
  settings: f.settings,
  archived: f.archived,
  storedDefault: storedDefault(f),
});

/**
 * A definition edit must say which version of it the caller saw (`updatedAt` as read). Missing: 428; another edit in
 * between: 409. Row writes use the row's `version` the same way (rows.ts).
 */
export function checkSeen(
  what: string,
  current: number | undefined,
  seen: number | undefined,
): void {
  if (seen === undefined) {
    throw new ApiProblem(
      428,
      "version_required",
      `Send updatedAt as you read it, so this change never replaces a newer edit of the ${what}. Read it again to get it`,
    );
  }
  if ((current ?? 0) !== seen) {
    throw new ApiProblem(
      409,
      "version_conflict",
      `Someone changed this ${what} (it was last changed at ${current ?? 0}, you had ${seen}). Reload it and apply your change again`,
    );
  }
}

export const invalid = (message: string, code = "invalid_input"): ApiProblem =>
  new ApiProblem(422, code, message);

/** Turns a refusal from D1 into the API's answer. */
export function mapD1(error: unknown): never {
  if (error instanceof ApiProblem) throw error;
  if (error instanceof D1Error) {
    if (error.kind === "platform") {
      throw new ApiProblem(
        503,
        "database_unavailable",
        "The database could not be reached right now. Try again",
      );
    }
    if (/_ag_meta\.version|NOT NULL constraint failed: _ag_meta/i.test(error.message)) {
      throw new ApiProblem(
        409,
        "schema_changed",
        "The schema changed while you were saving. Reload and try again",
      );
    }
    if (/no such (table|column)|has no column/i.test(error.message)) {
      throw new ApiProblem(
        409,
        "schema_changed",
        "The schema changed while you were saving. Reload and try again",
      );
    }
    if (/FOREIGN KEY/i.test(error.message)) {
      throw new ApiProblem(
        409,
        "relation_violation",
        "A relation points to a row that does not exist, or a row that other rows still use",
      );
    }
    if (/UNIQUE constraint failed: _ag_(tables|fields)/i.test(error.message)) {
      throw new ApiProblem(409, "name_taken", "That name is already used here");
    }
    throw new ApiProblem(
      409,
      "conflict",
      `The database refused the change: ${error.message.slice(0, 200)}`,
    );
  }
  throw error;
}

export async function run(
  r: Pick<Ready, "store" | "uuid">,
  statements: Statement[],
): Promise<Row[][]> {
  try {
    return await r.store.batch(r.uuid, statements);
  } catch (error) {
    return mapD1(error);
  }
}

/** The first statement of every schema change: fails the whole batch when someone else changed the schema meanwhile. */
const guard = (version: number): Statement => ({
  sql: `UPDATE "_ag_meta" SET "version" = CASE WHEN "version" = ? THEN "version" + 1 ELSE NULL END WHERE "id" = 1`,
  params: [version],
});

const fieldInsert = (tableKey: string, f: FieldDef, at: number): Statement => ({
  sql: `INSERT INTO "_ag_fields" ("id", "table_key", "name", "type", "label", "required", "default_json", "settings_json", "position", "archived_at", "created_at", "updated_at") VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  params: [
    f.id,
    tableKey,
    f.name,
    f.type,
    f.label,
    f.required ? 1 : 0,
    f.default === null ? null : JSON.stringify(f.default),
    JSON.stringify(f.settings),
    f.position,
    f.archived ? at : null,
    at,
    at,
  ],
});

// --- Field definitions ------------------------------------------------------------------------------------------------

/** Validates a field definition (bare name plus type, as the API and CLI receive it). */
export function buildField(
  input: FieldInput,
  catalog: Catalog,
  tableKey: string,
  position: number,
  siblings: FieldDef[],
): FieldDef {
  const type = input.type;
  if (!FIELD_TYPES.includes(type)) {
    throw invalid(`type: pick one of ${FIELD_TYPES.join(", ")}`, "invalid_field");
  }
  const name = checkBareName(input.name, "name");
  if (!name.ok) throw invalid(`name: ${name.message}`, "invalid_field");
  if (siblings.some((s) => s.name === name.name)) {
    throw new ApiProblem(
      409,
      "name_taken",
      `The table already has a field named "${name.name}" (${siblings.find((s) => s.name === name.name)!.key})`,
    );
  }
  const settings = cleanSettings(type, input.settings);
  if (!settings.ok) {
    throw invalid(`${fullName(name.name, type)}: ${settings.message}`, "invalid_field");
  }
  if (type === "relation") {
    const target = settings.settings.table!;
    if (target !== tableKey && !catalog.tables.some((t) => t.key === target && !t.archived)) {
      throw invalid(
        `${fullName(name.name, type)}: the table "${target}" does not exist in this database`,
        "invalid_field",
      );
    }
  }
  const label = (input.label ?? "").trim() || labelFromName(name.name);
  if (label.length > LIMITS.labelMax) {
    throw invalid(`label can have up to ${LIMITS.labelMax} characters`, "invalid_field");
  }
  let def: Shown = null;
  if (input.default !== undefined && input.default !== null) {
    if (type === "person" || type === "relation") {
      throw invalid(
        `${fullName(name.name, type)}: ${type} fields cannot have a default`,
        "invalid_field",
      );
    }
    const parsed = parseValue(
      { type, settings: settings.settings, required: false },
      input.default,
    );
    if (!parsed.ok) {
      throw invalid(`${fullName(name.name, type)}: default ${parsed.message}`, "invalid_field");
    }
    def = showValue({ type, settings: settings.settings }, parsed.stored);
  }
  return {
    id: newId("fld"),
    name: name.name,
    type,
    key: fullName(name.name, type),
    label,
    required: Boolean(input.required),
    default: def,
    settings: settings.settings,
    position,
    archived: false,
  };
}

function checkColumnLimit(fields: number): void {
  if (fields > LIMITS.maxFields) {
    throw new ApiProblem(
      409,
      "column_limit",
      `A table can have ${LIMITS.maxColumns} columns, ${LIMITS.reservedColumns} of them reserved for the system, so ${LIMITS.maxFields} fields. Archived fields still count`,
    );
  }
}

// --- Tables -----------------------------------------------------------------------------------------------------------

export async function listTables(who: Who, databaseId: string): Promise<ApiTable[]> {
  const r = await ready(await openDatabase(who, databaseId));
  return (await loadCatalog(r)).tables.filter((t) => !t.archived).map(presentTable);
}

export async function getTable(who: Who, databaseId: string, key: string): Promise<ApiTable> {
  const r = await ready(await openDatabase(who, databaseId));
  return presentTable(activeTable(await loadCatalog(r), key));
}

export async function createTable(
  who: Who,
  databaseId: string,
  input: { key: string; label?: string; fields?: FieldInput[] },
): Promise<ApiTable> {
  const opened = await openDatabase(who, databaseId);
  if (!can.manage(opened.role)) {
    throw new ApiProblem(403, "forbidden", "Only an owner can add tables");
  }
  const r = await ready(opened);
  const catalog = await loadCatalog(r);
  const key = checkBareName(input.key, "table key");
  if (!key.ok) throw invalid(`key: ${key.message}`, "invalid_table");
  if (RESERVED_TABLE_KEYS.has(key.name) || key.name.startsWith("sqlite")) {
    throw invalid(`key: "${key.name}" is reserved`, "invalid_table");
  }
  if (catalog.tables.some((t) => t.key === key.name)) {
    throw new ApiProblem(
      409,
      "name_taken",
      `The database already has a table "${key.name}"${catalog.tables.find((t) => t.key === key.name)!.archived ? " (archived)" : ""}`,
    );
  }
  if (catalog.tables.filter((t) => !t.archived).length >= LIMITS.maxTables) {
    throw new ApiProblem(409, "table_limit", `A database can have ${LIMITS.maxTables} tables`);
  }
  const label = (input.label ?? "").trim() || labelFromName(key.name);
  if (label.length > LIMITS.labelMax) {
    throw invalid(`label can have up to ${LIMITS.labelMax} characters`, "invalid_table");
  }
  const fields: FieldDef[] = [];
  for (const f of input.fields ?? []) {
    fields.push(buildField(f, catalog, key.name, fields.length, fields));
  }
  checkColumnLimit(fields.length);
  const at = Date.now();
  const position = catalog.tables.reduce((m, t) => Math.max(m, t.position), -1) + 1;
  await run(r, [
    guard(catalog.version),
    { sql: createTableSql(key.name, fields.map(specOf)) },
    { sql: indexSql(key.name) },
    {
      sql: `INSERT INTO "_ag_tables" ("key", "label", "position", "archived_at", "created_at", "updated_at") VALUES (?, ?, ?, NULL, ?, ?)`,
      params: [key.name, label, position, at, at],
    },
    ...fields.map((f) => fieldInsert(key.name, f, at)),
  ]);
  await recordEvent(who, {
    databaseId,
    action: "table.created",
    tableKey: key.name,
    detail: label,
  });
  return presentTable({ key: key.name, label, position, archived: false, fields });
}

export async function updateTable(
  who: Who,
  databaseId: string,
  key: string,
  input: { label: string; updatedAt?: number | undefined },
): Promise<ApiTable> {
  const opened = await openDatabase(who, databaseId);
  if (!can.manage(opened.role)) {
    throw new ApiProblem(403, "forbidden", "Only an owner can change tables");
  }
  const r = await ready(opened);
  const catalog = await loadCatalog(r);
  const table = activeTable(catalog, key);
  checkSeen("table", table.updatedAt, input.updatedAt);
  const label = input.label.trim();
  if (!label || label.length > LIMITS.labelMax) {
    throw invalid(`label must have 1 to ${LIMITS.labelMax} characters`, "invalid_table");
  }
  // The key is the table's physical name and never changes; only the label does.
  const at = Math.max(Date.now(), (table.updatedAt ?? 0) + 1);
  await run(r, [
    guard(catalog.version),
    {
      sql: `UPDATE "_ag_tables" SET "label" = ?, "updated_at" = ? WHERE "key" = ?`,
      params: [label, at, key],
    },
  ]);
  await recordEvent(who, { databaseId, action: "table.updated", tableKey: key, detail: label });
  return presentTable({ ...table, label, updatedAt: at });
}

export async function archiveTable(who: Who, databaseId: string, key: string): Promise<ApiTable> {
  const opened = await openDatabase(who, databaseId);
  if (!can.manage(opened.role)) {
    throw new ApiProblem(403, "forbidden", "Only an owner can archive tables");
  }
  const r = await ready(opened);
  const catalog = await loadCatalog(r);
  const table = activeTable(catalog, key);
  const users = catalog.tables
    .filter((t) => !t.archived && t.key !== key)
    .flatMap((t) =>
      t.fields
        .filter((f) => !f.archived && f.type === "relation" && f.settings.table === key)
        .map((f) => `${t.key}.${f.key}`),
    );
  if (users.length > 0) {
    throw new ApiProblem(
      409,
      "table_in_use",
      `Other tables still relate to "${key}": ${users.join(", ")}. Archive those fields first`,
    );
  }
  await run(r, [
    guard(catalog.version),
    {
      sql: `UPDATE "_ag_tables" SET "archived_at" = ?, "updated_at" = ? WHERE "key" = ?`,
      params: [Date.now(), Date.now(), key],
    },
  ]);
  await recordEvent(who, {
    databaseId,
    action: "table.archived",
    tableKey: key,
    detail: table.label,
  });
  return presentTable({ ...table, archived: true });
}

export type Overview = {
  tables: { key: string; label: string; fields: number; rows: number }[];
  totals: { tables: number; rows: number };
};

export async function overview(who: Who, databaseId: string): Promise<Overview> {
  const r = await ready(await openDatabase(who, databaseId));
  const catalog = await loadCatalog(r);
  const live = catalog.tables.filter((t) => !t.archived);
  const counts =
    live.length > 0
      ? await run(
          r,
          live.map((t) => ({
            sql: `SELECT COUNT(*) AS n FROM ${ident(t.key)} WHERE "archived_at" IS NULL`,
          })),
        )
      : [];
  const tables = live.map((t, i) => ({
    key: t.key,
    label: t.label,
    fields: t.fields.filter((f) => !f.archived).length,
    rows: num(counts[i]![0]!.n),
  }));
  return {
    tables,
    totals: { tables: tables.length, rows: tables.reduce((s, t) => s + t.rows, 0) },
  };
}

// --- Fields -----------------------------------------------------------------------------------------------------------

export async function listFields(
  who: Who,
  databaseId: string,
  tableKey: string,
  options: { archived?: boolean } = {},
): Promise<ApiField[]> {
  const r = await ready(await openDatabase(who, databaseId));
  const table = activeTable(await loadCatalog(r), tableKey);
  return table.fields.filter((f) => options.archived || !f.archived).map(presentField);
}

export function findField(table: TableDef, key: string): FieldDef {
  const field = table.fields.find((f) => f.key === key);
  if (!field) {
    throw new ApiProblem(
      404,
      "not_found",
      `${table.key} has no field "${key}". Use the full field key, like contact_email__email`,
    );
  }
  return field;
}

export async function getField(
  who: Who,
  databaseId: string,
  tableKey: string,
  key: string,
): Promise<ApiField> {
  const r = await ready(await openDatabase(who, databaseId));
  return presentField(findField(activeTable(await loadCatalog(r), tableKey), key));
}

const countRows = async (r: Ready, tableKey: string): Promise<number> =>
  num((await run(r, [{ sql: `SELECT COUNT(*) AS n FROM ${ident(tableKey)}` }]))[0]![0]!.n);

export async function addField(
  who: Who,
  databaseId: string,
  tableKey: string,
  input: FieldInput,
): Promise<ApiField> {
  const opened = await openDatabase(who, databaseId);
  if (!can.manage(opened.role)) {
    throw new ApiProblem(403, "forbidden", "Only an owner can add fields");
  }
  const r = await ready(opened);
  const catalog = await loadCatalog(r);
  const table = activeTable(catalog, tableKey);
  const field = buildField(
    input,
    catalog,
    tableKey,
    table.fields.reduce((m, f) => Math.max(m, f.position), -1) + 1,
    table.fields,
  );
  checkColumnLimit(table.fields.length + 1);
  const existing = await countRows(r, tableKey);
  if (field.required && field.default === null && existing > 0) {
    throw new ApiProblem(
      409,
      "field_needs_default",
      `${existing} existing row${existing === 1 ? "" : "s"} would have no value for the required field ${field.key}. Give it a default, or add it as optional`,
    );
  }
  const at = Date.now();
  await run(r, [
    guard(catalog.version),
    { sql: `ALTER TABLE ${ident(tableKey)} ADD COLUMN ${columnSql(specOf(field))}` },
    fieldInsert(tableKey, field, at),
  ]);
  await recordEvent(who, { databaseId, action: "field.added", tableKey, detail: field.key });
  return presentField(field);
}

export type FieldChange = {
  name?: string;
  type?: FieldType;
  label?: string;
  required?: boolean;
  default?: Shown | undefined;
  settings?: Record<string, unknown>;
  clearInvalid?: boolean;
  preview?: boolean;
  updatedAt?: number;
};
export type Impact = {
  rows: number;
  invalid: number;
  rewrites: number;
  samples: { id: string; value: Shown; message: string }[];
};
export type FieldUpdate = { field: ApiField; impact: Impact; applied: boolean };

/** What a stored value of the old field would become under the new field, as a value the new type accepts (or one it will refuse). */
function convert(oldType: FieldType, newType: FieldType, shown: Shown): unknown {
  if (oldType === newType) return shown;
  if (shown === null) return null;
  switch (newType) {
    case "integer": {
      if (typeof shown === "number") return shown;
      const text = String(shown);
      if (/^-?\d+$/.test(text)) return Number(text);
      const dec = /^(-?\d+)\.0+$/.exec(text);
      return dec ? Number(dec[1]) : shown;
    }
    case "decimal": {
      return typeof shown === "boolean" ? shown : String(shown);
    }
    case "checkbox": {
      return shown === "true" ? true : shown === "false" ? false : shown;
    }
    case "timestamp": {
      return oldType === "date" ? `${shown}T00:00:00Z` : shown;
    }
    case "date": {
      return oldType === "timestamp" ? String(shown).slice(0, 10) : shown;
    }
    default: {
      return String(shown);
    }
  }
}

const BLOCKED: ReadonlySet<FieldType> = new Set<FieldType>(["person", "relation"]);
const SCAN_LIMIT = 100_000;
const REWRITE_LIMIT = 2000;

export async function updateField(
  who: Who,
  databaseId: string,
  tableKey: string,
  key: string,
  input: FieldChange,
): Promise<FieldUpdate> {
  const opened = await openDatabase(who, databaseId);
  if (!can.manage(opened.role)) {
    throw new ApiProblem(403, "forbidden", "Only an owner can change fields");
  }
  const r = await ready(opened);
  const catalog = await loadCatalog(r);
  const table = activeTable(catalog, tableKey);
  const old = findField(table, key);
  if (old.archived) throw new ApiProblem(409, "field_archived", `${old.key} is archived`);
  if (!input.preview) checkSeen("field", old.updatedAt, input.updatedAt);
  const type = input.type ?? old.type;
  const name =
    input.name === undefined
      ? old.name
      : (() => {
          const n = checkBareName(input.name, "name");
          if (!n.ok) throw invalid(`name: ${n.message}`, "invalid_field");
          return n.name;
        })();
  if (name !== old.name && table.fields.some((f) => f.name === name)) {
    throw new ApiProblem(409, "name_taken", `The table already has a field named "${name}"`);
  }
  if (type !== old.type && (BLOCKED.has(type) || BLOCKED.has(old.type))) {
    throw new ApiProblem(
      409,
      "type_change_unsupported",
      `Fields of type ${old.type} cannot be converted. Add a new field and move the values`,
    );
  }
  // Settings carry over when the type stays; a new type starts from the settings given.
  const rawSettings = input.settings ?? (type === old.type ? presentField(old).settings : {});
  const cleaned = cleanSettings(type, rawSettings);
  if (!cleaned.ok) throw invalid(`${fullName(name, type)}: ${cleaned.message}`, "invalid_field");
  if (type === "relation" && cleaned.settings.table !== old.settings.table) {
    throw new ApiProblem(
      409,
      "relation_target_locked",
      "A relation cannot point to another table. Add a new field",
    );
  }
  const required = input.required ?? old.required;
  const label = input.label === undefined ? old.label : input.label.trim() || labelFromName(name);
  let def: Shown = "default" in input && input.default !== undefined ? input.default : old.default;
  if (type !== old.type && !("default" in input && input.default !== undefined)) def = null;
  if (def !== null) {
    if (type === "person" || type === "relation") {
      throw invalid(
        `${fullName(name, type)}: ${type} fields cannot have a default`,
        "invalid_field",
      );
    }
    const parsed = parseValue({ type, settings: cleaned.settings, required: false }, def);
    if (!parsed.ok) {
      throw invalid(`${fullName(name, type)}: default ${parsed.message}`, "invalid_field");
    }
    def = showValue({ type, settings: cleaned.settings }, parsed.stored);
  }
  const next: FieldDef = {
    ...old,
    name,
    type,
    key: fullName(name, type),
    label,
    required,
    default: def,
    settings: cleaned.settings,
  };
  const typeChanged = type !== old.type;
  const constraintsChanged =
    typeChanged ||
    required !== old.required ||
    JSON.stringify(cleaned.settings) !== JSON.stringify(old.settings);
  const renamed = next.key !== old.key;
  const scaleChanged =
    type === "decimal" && !typeChanged && cleaned.settings.scale !== old.settings.scale;

  // The impact on the rows that exist.
  const impact: Impact = { rows: 0, invalid: 0, rewrites: 0, samples: [] };
  const updates: { id: string; stored: string | number | null }[] = [];
  let bulkCopy = false;
  if (constraintsChanged || scaleChanged) {
    const total = await countRows(r, tableKey);
    impact.rows = total;
    if (total > SCAN_LIMIT) {
      throw new ApiProblem(
        413,
        "table_too_large",
        `This change needs to check every row, and the table has more than ${SCAN_LIMIT.toLocaleString("en")}. Archive rows or split the table first`,
      );
    }
    const values = total
      ? (
          await run(r, [{ sql: `SELECT "id", ${ident(old.key)} AS "v" FROM ${ident(tableKey)}` }])
        )[0]!
      : [];
    let sameRepresentation = true;
    for (const row of values) {
      const shown = showValue(old, row.v);
      if (shown === null) {
        if (required && def === null) {
          impact.invalid += 1;
          if (impact.samples.length < 5) {
            impact.samples.push({
              id: String(row.id),
              value: null,
              message: "has no value and the field is now required",
            });
          }
        }
        continue;
      }
      if (scaleChanged) {
        impact.invalid += 1;
        if (impact.samples.length < 5) {
          impact.samples.push({
            id: String(row.id),
            value: shown,
            message: "has a value; the number of decimal places cannot change while values exist",
          });
        }
        continue;
      }
      const parsed = parseValue(
        { type, settings: cleaned.settings, required },
        convert(old.type, type, shown),
      );
      if (!parsed.ok) {
        impact.invalid += 1;
        if (impact.samples.length < 5) {
          impact.samples.push({ id: String(row.id), value: shown, message: parsed.message });
        }
        updates.push({ id: String(row.id), stored: null });
        continue;
      }
      if (parsed.stored !== row.v) sameRepresentation = false;
      updates.push({ id: String(row.id), stored: parsed.stored });
    }
    bulkCopy = sameRepresentation && !updates.some((u) => u.stored === null);
    if (typeChanged) impact.rewrites = bulkCopy ? 0 : updates.length;
    if (impact.rewrites > REWRITE_LIMIT) {
      throw new ApiProblem(
        413,
        "change_too_large",
        `Converting ${old.key} to ${next.key} rewrites ${impact.rewrites.toLocaleString("en")} values; up to ${REWRITE_LIMIT.toLocaleString("en")} can be converted at once. Add a new field instead`,
      );
    }
  }
  const shownField = presentField(next);
  if (input.preview) return { field: shownField, impact, applied: false };
  if (impact.invalid > 0 && !(input.clearInvalid && !required)) {
    throw new ApiProblem(
      409,
      "incompatible_values",
      `${impact.invalid} of ${impact.rows} row${impact.rows === 1 ? "" : "s"} would not fit ${next.key}${input.clearInvalid && required ? " (a required field cannot be cleared)" : input.clearInvalid ? "" : ". Preview the change, fix those values, or set clearInvalid to empty them"}. First: ${impact.samples
        .map((s) => `${s.id} ${s.message}`)
        .slice(0, 3)
        .join("; ")}`,
    );
  }

  const at = Math.max(Date.now(), (old.updatedAt ?? 0) + 1);
  const catalogUpdate: Statement = {
    sql: `UPDATE "_ag_fields" SET "name" = ?, "type" = ?, "label" = ?, "required" = ?, "default_json" = ?, "settings_json" = ?, "updated_at" = ? WHERE "id" = ?`,
    params: [
      name,
      type,
      label,
      required ? 1 : 0,
      def === null ? null : JSON.stringify(def),
      JSON.stringify(cleaned.settings),
      at,
      old.id,
    ],
  };
  const statements: Statement[] = [guard(catalog.version)];
  const labelOnly = !constraintsChanged && !renamed;
  const defaultChanged = JSON.stringify(def) !== JSON.stringify(old.default);
  if (!labelOnly && !constraintsChanged && !defaultChanged) {
    statements.push({
      sql: `ALTER TABLE ${ident(tableKey)} RENAME COLUMN ${ident(old.key)} TO ${ident(next.key)}`,
    });
  } else if (!labelOnly) {
    const fields = table.fields.map((f) => (f.id === old.id ? next : f));
    const copy = new Map<string, string>();
    if (typeChanged) {
      // Stage the converted values in a column with the new name, then rebuild the table around it.
      statements.push({
        sql: `ALTER TABLE ${ident(tableKey)} ADD COLUMN ${ident(next.key)} ${SQL_TYPE[type]}`,
      });
      if (bulkCopy) {
        statements.push({
          sql: `UPDATE ${ident(tableKey)} SET ${ident(next.key)} = ${ident(old.key)}`,
        });
      } else {
        for (const u of updates) {
          statements.push({
            sql: `UPDATE ${ident(tableKey)} SET ${ident(next.key)} = ? WHERE "id" = ?`,
            params: [u.stored, u.id],
          });
        }
      }
    } else {
      if (renamed) copy.set(next.key, ident(old.key));
      for (const u of updates.filter((u) => u.stored === null)) {
        statements.push({
          sql: `UPDATE ${ident(tableKey)} SET ${ident(old.key)} = NULL WHERE "id" = ?`,
          params: [u.id],
        });
      }
    }
    // Rows without a value get the default when the field becomes required.
    if (required && def !== null && (!old.required || typeChanged)) {
      statements.push({
        sql: `UPDATE ${ident(tableKey)} SET ${ident(next.key === old.key || typeChanged ? next.key : old.key)} = ? WHERE ${ident(next.key === old.key || typeChanged ? next.key : old.key)} IS NULL`,
        params: [storedDefault(next)],
      });
    }
    statements.push(...rebuildStatements(tableKey, fields.map(specOf), copy));
  }
  statements.push(catalogUpdate);
  await run(r, statements);
  await recordEvent(who, { databaseId, action: "field.updated", tableKey, detail: next.key });
  return { field: presentField({ ...next, updatedAt: at }), impact, applied: true };
}

export async function archiveField(
  who: Who,
  databaseId: string,
  tableKey: string,
  key: string,
): Promise<ApiField> {
  const opened = await openDatabase(who, databaseId);
  if (!can.manage(opened.role)) {
    throw new ApiProblem(403, "forbidden", "Only an owner can archive fields");
  }
  const r = await ready(opened);
  const catalog = await loadCatalog(r);
  const table = activeTable(catalog, tableKey);
  const field = findField(table, key);
  if (field.archived) return presentField(field);
  const at = Date.now();
  const next = { ...field, archived: true };
  const statements: Statement[] = [guard(catalog.version)];
  // A required column stops being NOT NULL so rows can still be added without it.
  if (field.required) {
    statements.push(
      ...rebuildStatements(
        tableKey,
        table.fields.map((f) => specOf(f.id === field.id ? next : f)),
        new Map(),
      ),
    );
  }
  statements.push({
    sql: `UPDATE "_ag_fields" SET "archived_at" = ?, "updated_at" = ? WHERE "id" = ?`,
    params: [at, at, field.id],
  });
  await run(r, statements);
  await recordEvent(who, { databaseId, action: "field.archived", tableKey, detail: field.key });
  return presentField(next);
}
