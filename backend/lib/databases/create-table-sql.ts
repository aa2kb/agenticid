import { columnSql } from "./column-sql";
import type { ColumnSpec } from "./column-sql";
import { ident } from "./ident";

const SYSTEM_DEFINITIONS = [
  `"id" TEXT PRIMARY KEY NOT NULL`,
  `"created_at" INTEGER NOT NULL`,
  `"updated_at" INTEGER NOT NULL`,
  `"created_by" TEXT NOT NULL`,
  `"updated_by" TEXT NOT NULL`,
  `"archived_at" INTEGER`,
  `"version" INTEGER NOT NULL DEFAULT 1`,
] as const;

/** Creates a user's table with the system columns first, then its fields. */
export function createTableSql(name: string, fields: readonly ColumnSpec[]): string {
  const columns = fields.map((field) => columnSql(field));
  return `CREATE TABLE ${ident(name)} (${[...SYSTEM_DEFINITIONS, ...columns].join(", ")})`;
}
