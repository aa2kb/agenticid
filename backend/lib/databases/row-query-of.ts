import type { z } from "zod";

import { isFlagOn } from "./is-flag-on";
import type { RowQuery } from "./row-page";
import type { rowsQuery } from "./row-schemas";

/** The rows a query string asks for. `filter` may come once or repeated, `fields` is a comma-separated list. */
export function rowQueryOf(query: z.infer<typeof rowsQuery>): RowQuery {
  const { archived, fields, filter } = query;
  return {
    limit: query.limit,
    cursor: query.cursor,
    q: query.q,
    sort: query.sort,
    filter: typeof filter === "string" ? [filter] : filter,
    fields: fields?.split(",").filter((key) => key !== ""),
    archived: isFlagOn(archived),
  };
}
