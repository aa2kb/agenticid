/**
 * Where the data of a database lives: one D1 database of its own per AgenticID database, created and queried through
 * Cloudflare's REST API with a dedicated D1-only token (a Worker binding cannot open a database created after the
 * deploy). The D1 UUID always comes from database_instances after the caller was authorized, never from a request,
 * and the token and the SQL stay on the server.
 *
 * Two implementations: the REST one (production, customer-d1.ts) and an in-memory one for tests
 * (backend/tests/support/memory-d1.ts), set with installDatabases() of backend/tests/support/stores.ts.
 */
export type Cell = string | number | null;
export type Statement = { sql: string; params?: Cell[] | undefined };
/** A part of a WHERE clause with the values it compares with. */
export type Condition = { sql: string; params: Cell[] };
export type Row = Record<string, Cell>;

export type DatabaseStore = {
  /** Creates the D1 database with this name, or returns the one an earlier attempt created. */
  create: (name: string) => Promise<{ uuid: string; existed: boolean }>;
  /** The statements as ONE transaction (all or none). One result list of rows per statement. */
  batch: (uuid: string, statements: Statement[]) => Promise<Row[][]>;
  /** Size of the database file in bytes. */
  size: (uuid: string) => Promise<number>;
};
