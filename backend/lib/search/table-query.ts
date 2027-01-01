import { ident } from "../databases/ident";
import type { TableDef } from "../databases/load-catalog";
import { searchableFields } from "./searchable-fields";

const columnText = (column: string): string => `COALESCE(${ident(column)}, '')`;

/** What the index of one table reads, or null when the table has no text field. */
export function tableQuery(table: TableDef): { query: string; columns: string[] } | null {
  const columns = searchableFields(table).map((field) => field.key);
  const [first] = columns;
  if (first === undefined) return null;
  const content = columns.map((column) => columnText(column)).join(` || ' ' || `);
  const query = `SELECT "id" AS id, COALESCE(NULLIF(trim(${columnText(first)}), ''), "id") AS title, trim(${content}) AS content, 'row' AS meta_kind, "updated_at" AS meta_updated FROM ${ident(table.key)} WHERE "archived_at" IS NULL`;
  return { query, columns };
}
