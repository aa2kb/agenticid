import type { Who } from "./access";
import { ident } from "./ident";
import { openCatalog } from "./open-catalog";
import { readCount } from "./read-count";
import { runStatements } from "./run-statements";

export type Overview = {
  tables: { key: string; label: string; fields: number; rows: number }[];
  totals: { tables: number; rows: number };
};

/** The active tables of a database with how many fields and rows each has. */
export async function overview(who: Who, databaseId: string): Promise<Overview> {
  const { source, catalog } = await openCatalog(who, databaseId);
  const active = catalog.tables.filter((table) => !table.archived);
  const statements = active.map(({ key }) => ({
    sql: `SELECT COUNT(*) AS n FROM ${ident(key)} WHERE "archived_at" IS NULL`,
  }));
  const counts = statements.length > 0 ? await runStatements(source, statements) : [];
  const tables = active.map(({ fields, key, label }, index) => ({
    key,
    label,
    fields: fields.filter((field) => !field.archived).length,
    rows: readCount(counts[index]),
  }));
  let rows = 0;
  for (const table of tables) rows += table.rows;
  return { tables, totals: { tables: tables.length, rows } };
}
