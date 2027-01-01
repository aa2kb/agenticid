import type { ColumnSpec } from "./column-sql";
import { createTableSql } from "./create-table-sql";
import { ident } from "./ident";
import { indexSql } from "./index-sql";
import type { Statement } from "./store";
import { SYSTEM_COLUMNS } from "./system-columns";

/**
 * Replaces a table by a new definition in one transaction: create the new table, copy the rows, drop the old one,
 * rename. `copy` maps a column of the new table to the column (or expression) of the old table it is filled from; the
 * others keep their name. Foreign keys from other tables are checked at the end of the batch, not row by row.
 */
export function rebuildStatements(
  tableKey: string,
  fields: readonly ColumnSpec[],
  copy: ReadonlyMap<string, string>,
): Statement[] {
  const table = ident(tableKey);
  const next = `${tableKey}__new`;
  const columns = [...SYSTEM_COLUMNS, ...fields.map((field) => field.key)];
  const target = columns.map((column) => ident(column)).join(", ");
  const source = columns.map((column) => copy.get(column) ?? ident(column)).join(", ");
  return [
    { sql: "PRAGMA defer_foreign_keys = ON" },
    { sql: createTableSql(next, fields) },
    { sql: `INSERT INTO ${ident(next)} (${target}) SELECT ${source} FROM ${table}` },
    { sql: `DROP TABLE ${table}` },
    { sql: `ALTER TABLE ${ident(next)} RENAME TO ${table}` },
    { sql: indexSql(tableKey) },
  ];
}
