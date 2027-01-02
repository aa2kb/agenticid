/**
 * The catalog of a database: its tables and fields, kept in the database's own D1 (`_ag_tables`, `_ag_fields`) next to
 * the real tables they describe. Every change of the schema is ONE transaction that alters the real table and the
 * catalog together, and carries a version guard so two changes made at the same moment cannot both win.
 */
import { z } from "zod";

import type { FieldDef } from "@/lib/databases/field-def";
import { FIELD_TYPES } from "@/lib/databases/field-types";
import { fullName } from "@/lib/databases/full-name";

import type { Ready } from "./ready";
import type { Row } from "./store";

export type TableDef = {
  key: string;
  label: string;
  position: number;
  archived: boolean;
  updatedAt?: number;
  fields: FieldDef[];
};
export type Catalog = { version: number; tables: TableDef[] };

const metaRow = z.object({ version: z.number() });
const tableRow = z.object({
  key: z.string(),
  label: z.string(),
  position: z.number(),
  archived_at: z.number().nullable(),
  updated_at: z.number(),
});
const fieldRow = z.object({
  id: z.string(),
  table_key: z.string(),
  name: z.string(),
  type: z.enum(FIELD_TYPES),
  label: z.string(),
  required: z.number(),
  default_json: z.string().nullable(),
  settings_json: z.string(),
  position: z.number(),
  archived_at: z.number().nullable(),
  updated_at: z.number(),
});

const shownValue = z.union([z.string(), z.number(), z.boolean(), z.null()]);
const selectOption = z.object({ key: z.string(), label: z.string() });
const fieldSettings = z.object({
  maxLength: z.number().exactOptional(),
  min: z.number().exactOptional(),
  max: z.number().exactOptional(),
  precision: z.number().exactOptional(),
  scale: z.number().exactOptional(),
  options: z.array(selectOption).exactOptional(),
  table: z.string().exactOptional(),
});

/** Each field with the key of the table it belongs to. */
function readField(row: Row): { tableKey: string; field: FieldDef } {
  const stored = fieldRow.parse(row);
  const { id, label, name, position, type } = stored;
  const field: FieldDef = {
    id,
    name,
    type,
    key: fullName(name, type),
    label,
    required: stored.required === 1,
    default: stored.default_json ? shownValue.parse(JSON.parse(stored.default_json)) : null,
    settings: fieldSettings.parse(JSON.parse(stored.settings_json)),
    position,
    archived: stored.archived_at !== null,
    updatedAt: stored.updated_at,
  };
  return { tableKey: stored.table_key, field };
}

function readTable(row: Row, fields: FieldDef[]): TableDef {
  const { key, label, position, ...stored } = tableRow.parse(row);
  return {
    key,
    label,
    position,
    archived: stored.archived_at !== null,
    updatedAt: stored.updated_at,
    fields,
  };
}

/** Reads the tables and fields of a database, archived ones included, with the version a schema change must name. */
export async function loadCatalog({
  store,
  uuid,
}: Pick<Ready, "store" | "uuid">): Promise<Catalog> {
  const [meta = [], tables = [], fields = []] = await store.batch(uuid, [
    { sql: `SELECT "version" FROM "_ag_meta" WHERE "id" = 1` },
    { sql: `SELECT * FROM "_ag_tables" ORDER BY "position", "key"` },
    { sql: `SELECT * FROM "_ag_fields" ORDER BY "table_key", "position", "created_at"` },
  ]);
  const known = fields.map((row) => readField(row));
  const fieldsOf = (row: Row): FieldDef[] =>
    known.filter(({ tableKey }) => tableKey === row.key).map(({ field }) => field);
  return {
    version: meta[0] ? metaRow.parse(meta[0]).version : 1,
    tables: tables.map((row) => readTable(row, fieldsOf(row))),
  };
}
