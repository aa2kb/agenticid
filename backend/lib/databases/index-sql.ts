import { ident } from "./ident";

/** The index every table gets: the default listing order (newest first by creation, id as tie-break). */
export const indexSql = (tableKey: string): string =>
  `CREATE INDEX IF NOT EXISTS ${ident(`${tableKey}_listing`)} ON ${ident(tableKey)} ("archived_at", "created_at", "id")`;
