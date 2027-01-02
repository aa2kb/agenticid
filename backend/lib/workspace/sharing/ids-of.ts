import type { SQL } from "drizzle-orm";
import { sql } from "void/db";

/** A set of IDs as one JSON parameter, so a long inventory stays within the limit on query parameters. */
export function idsOf(ids: string[]): SQL {
  const list = JSON.stringify([...new Set(ids)]);
  return sql`(select value from jsonb_array_elements_text(${list}::jsonb))`;
}
