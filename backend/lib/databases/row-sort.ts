import type { TableDef } from "./load-catalog";
import { resolveKey } from "./resolve-key";

export type RowSort = { column: string; direction: "asc" | "desc" };

const SYSTEM_SORTS: ReadonlySet<string> = new Set(["created_at", "updated_at"]);

/** The column and direction a `sort` names: a field key or a time, with `-` in front for descending. */
export function rowSort(table: TableDef, sort = "created_at"): RowSort {
  const key = sort.replace(/^[-+]/, "");
  const column = SYSTEM_SORTS.has(key) ? key : resolveKey(table, key).key;
  return { column, direction: sort.startsWith("-") ? "desc" : "asc" };
}
