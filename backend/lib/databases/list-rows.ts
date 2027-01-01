import { LIMITS } from "@/lib/databases/fields";

import type { Who } from "./access";
import { activeTable } from "./active-table";
import { afterCursor } from "./after-cursor";
import { ident } from "./ident";
import { inCondition } from "./in-condition";
import type { TableDef } from "./load-catalog";
import { openCatalog } from "./open-catalog";
import { parseFilter } from "./parse-filter";
import { presentRow } from "./present-row";
import { readCount } from "./read-count";
import { relationLabels } from "./relation-labels";
import { resolveKey } from "./resolve-key";
import { rowCursor } from "./row-cursor";
import type { RowPage, RowQuery } from "./row-page";
import { rowSort } from "./row-sort";
import type { RowSort } from "./row-sort";
import { runStatements } from "./run-statements";
import { searchCondition } from "./search-condition";
import type { Condition, Row, Statement } from "./store";
import { SYSTEM_COLUMNS } from "./system-columns";
import type { TableTarget } from "./targets";

type RowsPlan = {
  conditions: Condition[];
  sort: RowSort;
  cursor: string | undefined;
  limit: number;
  /** The fields to answer with; undefined for all of them. */
  only: ReadonlySet<string> | undefined;
};

function readConditions(table: TableDef, query: RowQuery): Condition[] {
  const archived = query.archived ? `"archived_at" IS NOT NULL` : `"archived_at" IS NULL`;
  const filters = (query.filter ?? []).map((filter) => parseFilter(table, filter));
  const { ids = [] } = query;
  const named = ids.length > 0 ? [inCondition("id", ids)] : [];
  const search = searchCondition(table, query.q);
  return [{ sql: archived, params: [] }, ...filters, ...named, ...(search ? [search] : [])];
}

function planRows(table: TableDef, query: RowQuery): RowsPlan {
  const { cursor, fields = [] } = query;
  const only = new Set(fields.map((key) => resolveKey(table, key).key));
  return {
    conditions: readConditions(table, query),
    sort: rowSort(table, query.sort),
    cursor: cursor === "" ? undefined : cursor,
    limit: Math.min(Math.max(query.limit ?? LIMITS.pageDefault, 1), LIMITS.pageMax),
    only: only.size > 0 ? only : undefined,
  };
}

function selectFrom(tableKey: string, columns: string, conditions: Condition[]): Condition {
  const where = conditions.map(({ sql }) => sql).join(" AND ");
  return {
    sql: `SELECT ${columns} FROM ${ident(tableKey)} WHERE ${where}`,
    params: conditions.flatMap(({ params }) => params),
  };
}

/** One row more than the page holds tells whether there is a next page. The first page also counts all rows. */
function rowStatements(tableKey: string, plan: RowsPlan): Statement[] {
  const { conditions, cursor, limit, only, sort } = plan;
  const after = cursor === undefined ? [] : [afterCursor(sort, cursor)];
  const columns = only ? [...new Set([...SYSTEM_COLUMNS, ...only, sort.column])] : [];
  const selected = only ? columns.map((column) => ident(column)).join(", ") : "*";
  const { params, sql } = selectFrom(tableKey, selected, [...conditions, ...after]);
  const column = ident(sort.column);
  const direction = sort.direction.toUpperCase();
  const order = `(${column} IS NULL) ASC, ${column} ${direction}, "id" ${direction}`;
  const page = { sql: `${sql} ORDER BY ${order} LIMIT ${limit + 1}`, params };
  if (cursor !== undefined) return [page];
  return [page, selectFrom(tableKey, "COUNT(*) AS n", conditions)];
}

function nextCursor(sort: RowSort, last: Row | undefined): string | null {
  if (!last) return null;
  const place = { value: last[sort.column] ?? null, id: String(last.id) };
  return rowCursor.encode(sort, place);
}

/** The rows of a table, a page at a time: searched, filtered and sorted. */
export async function listRows(
  who: Who,
  { databaseId, table: tableKey }: TableTarget,
  query: RowQuery,
): Promise<RowPage> {
  const { catalog, source } = await openCatalog(who, databaseId);
  const table = activeTable(catalog, tableKey);
  const plan = planRows(table, query);
  const [found = [], counted] = await runStatements(source, rowStatements(tableKey, plan));
  const page = found.slice(0, plan.limit);
  const rows = page.map((row) => presentRow(table, row, plan.only));
  return {
    rows,
    next: found.length > plan.limit ? nextCursor(plan.sort, page.at(-1)) : null,
    total: counted ? readCount(counted) : null,
    labels: await relationLabels(source, catalog, { table, rows }),
  };
}
