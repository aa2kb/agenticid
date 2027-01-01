import { ident } from "./ident";
import { readCount } from "./read-count";
import type { Ready } from "./ready";
import { runStatements } from "./run-statements";

/** How many rows a table has, archived ones included. */
export async function countRows(source: Ready, tableKey: string): Promise<number> {
  const sql = `SELECT COUNT(*) AS n FROM ${ident(tableKey)}`;
  const [rows] = await runStatements(source, [{ sql }]);
  return readCount(rows);
}
