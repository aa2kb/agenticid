import { getTableName, is } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";

/** Collects the Drizzle PostgreSQL tables exported by a schema module, sorted by name (stable output). */
export function listTables(schema: Record<string, unknown>): readonly PgTable[] {
  return Object.values(schema)
    .filter((value): value is PgTable => is(value, PgTable))
    .toSorted((a, b) => getTableName(a).localeCompare(getTableName(b)));
}
