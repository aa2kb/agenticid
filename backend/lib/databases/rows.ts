/**
 * Rows: real rows of the real table, addressed by full field keys (`units__integer`). Every write is one D1 transaction
 * that changes the row, keeps its place in `record_refs` and appends its entry to `record_timeline`.
 */
import type { Role, Who } from "./access";
import { activeTable } from "./active-table";
import { ident } from "./ident";
import { inCondition } from "./in-condition";
import { openCatalog } from "./open-catalog";
import { presentRow } from "./present-row";
import type { ApiRow } from "./present-row";
import { presentTable } from "./present-table";
import type { ApiTable } from "./present-table";
import { runStatements } from "./run-statements";
import type { TableTarget } from "./targets";

type ItemRows = {
  /** The database and this caller's role in it. */
  d: { id: string; name: string; role: Role };
  /** The table. */
  t: ApiTable;
  rows: Map<string, ApiRow>;
};

/** A small group from one table. Check current grants and live fields before reading any row. */
export async function rowsForItems(
  who: Who,
  { databaseId, table: tableKey }: TableTarget,
  ids: string[],
): Promise<ItemRows> {
  const { catalog, source } = await openCatalog(who, databaseId);
  const table = activeTable(catalog, tableKey);
  const { params, sql } = inCondition("id", ids);
  const statement = { sql: `SELECT * FROM ${ident(table.key)} WHERE ${sql}`, params };
  const [rows = []] = await runStatements(source, [statement]);
  const { database, role } = source.opened;
  return {
    d: { id: databaseId, name: database.name, role },
    t: presentTable(table),
    rows: new Map(rows.map((row) => [String(row.id), presentRow(table, row)])),
  };
}
