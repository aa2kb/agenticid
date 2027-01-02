import { notFound } from "../api/not-found";
import type { Ready } from "./ready";
import { rowSelect } from "./row-select";
import { runStatements } from "./run-statements";
import type { Row } from "./store";

/** One stored row, archived or not; the 404 when it does not exist. */
export async function findRow(source: Ready, tableKey: string, rowId: string): Promise<Row> {
  const [found] = await runStatements(source, [rowSelect(tableKey, rowId)]);
  const row = found?.[0];
  if (!row) throw notFound();
  return row;
}
