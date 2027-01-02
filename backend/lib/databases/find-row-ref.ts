import { z } from "zod";

import { notFound } from "../api/not-found";
import type { Ready } from "./ready";
import { runStatements } from "./run-statements";

const refRow = z.object({ id: z.string() });

/** The record reference of a row, which its timeline hangs on. Archived rows keep theirs. */
export async function findRowRef(source: Ready, tableKey: string, rowId: string): Promise<string> {
  const sql = `SELECT "id" FROM "record_refs" WHERE "table_key" = ? AND "row_id" = ?`;
  const [found] = await runStatements(source, [{ sql, params: [tableKey, rowId] }]);
  const ref = found?.[0];
  if (!ref) throw notFound();
  return refRow.parse(ref).id;
}
