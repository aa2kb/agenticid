import { readArgument } from "../flags/read-argument";
import type { Context } from "../types";
import { readTablePath } from "./read-table-path";

type FieldPath = ReturnType<typeof readTablePath> & { field: string };

/** Reads which field a command works on: the database, the table and the full key of the field. */
export function readFieldPath(context: Context): FieldPath {
  return { ...readTablePath(context), field: readArgument(context, 2) };
}
