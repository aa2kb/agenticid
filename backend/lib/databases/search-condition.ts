import { ident } from "./ident";
import { likePattern } from "./like-pattern";
import type { TableDef } from "./load-catalog";
import type { Condition } from "./store";
import { TEXT_TYPES } from "./text-types";

const SEARCH_MAX = 100;

/** Matches the rows with this text in any of their text fields; null when there is nothing to search for or in. */
export function searchCondition(table: TableDef, search: string | undefined): Condition | null {
  const text = (search ?? "").trim().slice(0, SEARCH_MAX);
  const searchable = table.fields.filter(({ archived, type }) => !archived && TEXT_TYPES.has(type));
  if (text === "" || searchable.length === 0) return null;
  const matches = searchable.map(({ key }) => `${ident(key)} LIKE ? ESCAPE '\\'`);
  return { sql: `(${matches.join(" OR ")})`, params: searchable.map(() => likePattern(text)) };
}
