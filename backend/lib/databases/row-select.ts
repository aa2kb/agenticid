import { ident } from "./ident";
import type { Statement } from "./store";

/** Reads one whole row, archived or not. */
export const rowSelect = (tableKey: string, rowId: string): Statement => ({
  sql: `SELECT * FROM ${ident(tableKey)} WHERE "id" = ?`,
  params: [rowId],
});
