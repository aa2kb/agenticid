import { readArgument } from "../flags/read-argument";
import type { Context } from "../types";

type TablePath = { id: string; table: string };

/** Reads which table a command works on: the database, then the key of the table. */
export function readTablePath(context: Context): TablePath {
  return { id: readArgument(context, 0), table: readArgument(context, 1) };
}
