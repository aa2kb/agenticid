import { readArgument } from "../flags/read-argument";
import type { Context } from "../types";
import { readTablePath } from "./read-table-path";

type RowPath = ReturnType<typeof readTablePath> & { row: string };

/** Reads which row a command works on: the database, the table and the id of the row. */
export function readRowPath(context: Context): RowPath {
  return { ...readTablePath(context), row: readArgument(context, 2) };
}
