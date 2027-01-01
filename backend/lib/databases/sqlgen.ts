/**
 * SQL for the user's tables, built only from validated identifiers (lower case letters, digits, underscores) and bound
 * values. The only values written into SQL text are the defaults of DDL (CREATE/ALTER cannot bind), and those are
 * numbers that passed Number.isSafeInteger or strings with every quote doubled.
 */
import { SQL_TYPE } from "@/lib/databases/fields";
import type { FieldDef } from "@/lib/databases/fields";

import type { Statement } from "./store";

const IDENT = /^[a-z][a-z0-9_]*$/;

/** A quoted identifier; throws for anything that is not a validated name. */
export function ident(name: string): string {
  if (!IDENT.test(name)) throw new Error(`Unsafe identifier ${JSON.stringify(name)}`);
  return `"${name}"`;
}

export const SYSTEM_COLUMNS = [
  "id",
  "created_at",
  "updated_at",
  "created_by",
  "updated_by",
  "archived_at",
  "version",
] as const;
export const RESERVED_TABLE_KEYS: ReadonlySet<string> = new Set(["record_refs", "record_timeline"]);

const literal = (value: string | number): string => {
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value)) throw new Error("Unsafe number literal");
    return String(value);
  }
  return `'${value.replaceAll("'", "''")}'`;
};

/** The stored form of a field's default (set by the service from a validated value). */
export function columnSql(
  field: Pick<FieldDef, "key" | "type" | "required" | "settings" | "archived"> & {
    storedDefault: string | number | null;
  },
): string {
  const c = ident(field.key);
  const parts = [c, SQL_TYPE[field.type]];
  const strict = !field.archived;
  if (strict && field.required) parts.push("NOT NULL");
  if (field.storedDefault !== null) parts.push(`DEFAULT ${literal(field.storedDefault)}`);
  if (strict) {
    const { settings: s } = field;
    const null_ = `${c} IS NULL OR `;
    switch (field.type) {
      case "short_text":
      case "long_text": {
        parts.push(`CHECK (${null_}length(${c}) <= ${literal(s.maxLength ?? 255)})`);
        if (field.required) parts.push(`CHECK (length(trim(${c})) > 0)`);
        break;
      }
      case "integer":
      case "decimal": {
        if (s.min !== undefined) parts.push(`CHECK (${null_}${c} >= ${literal(s.min)})`);
        if (s.max !== undefined) parts.push(`CHECK (${null_}${c} <= ${literal(s.max)})`);
        break;
      }
      case "email": {
        parts.push(`CHECK (${null_}${c} LIKE '%_@_%')`);
        break;
      }
      case "phone": {
        parts.push(`CHECK (${null_}${c} LIKE '+%')`);
        break;
      }
      case "url": {
        parts.push(`CHECK (${null_}${c} LIKE 'http://%' OR ${c} LIKE 'https://%')`);
        break;
      }
      case "date": {
        parts.push(`CHECK (${null_}date(${c}) = ${c})`);
        break;
      }
      case "checkbox": {
        parts.push(`CHECK (${null_}${c} IN (0, 1))`);
        break;
      }
      case "single_select": {
        parts.push(
          `CHECK (${null_}${c} IN (${(s.options ?? []).map((o) => literal(o.key)).join(", ")}))`,
        );
        break;
      }
      case "relation": {
        parts.push(`REFERENCES ${ident(s.table!)} ("id") ON DELETE RESTRICT`);
        break;
      }
      default: {
        break;
      }
    }
  }
  return parts.join(" ");
}

export type ColumnSpec = Parameters<typeof columnSql>[0];

export function createTableSql(tableKey: string, fields: ColumnSpec[], name = tableKey): string {
  const system = [
    `"id" TEXT PRIMARY KEY NOT NULL`,
    `"created_at" INTEGER NOT NULL`,
    `"updated_at" INTEGER NOT NULL`,
    `"created_by" TEXT NOT NULL`,
    `"updated_by" TEXT NOT NULL`,
    `"archived_at" INTEGER`,
    `"version" INTEGER NOT NULL DEFAULT 1`,
  ];
  return `CREATE TABLE ${ident(name)} (${[...system, ...fields.map((f) => columnSql(f))].join(", ")})`;
}

/** The index every table gets: the default listing order (newest first by creation, id as tie-break). */
export const indexSql = (tableKey: string): string =>
  `CREATE INDEX IF NOT EXISTS ${ident(`${tableKey}_listing`)} ON ${ident(tableKey)} ("archived_at", "created_at", "id")`;

/**
 * Replaces a table by a new definition in one transaction: create the new table, copy the rows, drop the old one,
 * rename. `copy` maps every column of the new table to the column (or expression) of the old table it is filled from.
 * Foreign keys from other tables are checked at the end of the batch, not row by row.
 */
export function rebuildStatements(
  tableKey: string,
  fields: ColumnSpec[],
  copy: Map<string, string>,
): Statement[] {
  const next = `${tableKey}__new`;
  const columns = [...SYSTEM_COLUMNS, ...fields.map((f) => f.key)];
  const source = columns.map((c) => copy.get(c) ?? ident(c));
  return [
    { sql: "PRAGMA defer_foreign_keys = ON" },
    { sql: createTableSql(tableKey, fields, next) },
    {
      sql: `INSERT INTO ${ident(next)} (${columns.map(ident).join(", ")}) SELECT ${source.join(", ")} FROM ${ident(tableKey)}`,
    },
    { sql: `DROP TABLE ${ident(tableKey)}` },
    { sql: `ALTER TABLE ${ident(next)} RENAME TO ${ident(tableKey)}` },
    { sql: indexSql(tableKey) },
  ];
}

/** Escapes % _ and \ for a LIKE pattern used with ESCAPE '\'. */
export const likePattern = (text: string) => `%${text.replaceAll(/[\\%_]/g, (m) => `\\${m}`)}%`;
