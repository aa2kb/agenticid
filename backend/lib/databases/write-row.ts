import { notFound } from "../api/not-found";
import type { Ready } from "./ready";
import { rowSelect } from "./row-select";
import { runStatements } from "./run-statements";
import type { Row, Statement } from "./store";
import type { RowTarget } from "./targets";

type Written = { row: Row; results: Row[][] };

/** Runs the writes of one row in one transaction that ends by reading the row back. */
export async function writeRow(
  source: Ready,
  { row: rowId, table }: RowTarget,
  writes: readonly Statement[],
): Promise<Written> {
  const results = await runStatements(source, [...writes, rowSelect(table, rowId)]);
  const row = results.at(-1)?.[0];
  if (!row) throw notFound();
  return { row, results };
}
