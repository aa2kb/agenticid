import { ident } from "./ident";
import { rowCursor } from "./row-cursor";
import type { RowSort } from "./row-sort";
import type { Condition } from "./store";

/**
 * Matches the rows that come after the cursor. Rows come as: values ascending (or descending), then rows without a
 * value, each group ordered by id.
 */
export function afterCursor(sort: RowSort, cursor: string): Condition {
  const { id, value } = rowCursor.decode(sort, cursor);
  const column = ident(sort.column);
  const after = sort.direction === "asc" ? ">" : "<";
  if (value === null) return { sql: `${column} IS NULL AND "id" ${after} ?`, params: [id] };
  const beyond = `${column} ${after} ? OR (${column} = ? AND "id" ${after} ?)`;
  return {
    sql: `((${column} IS NOT NULL AND (${beyond})) OR ${column} IS NULL)`,
    params: [value, value, id],
  };
}
