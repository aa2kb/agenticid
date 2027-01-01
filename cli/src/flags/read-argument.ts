import type { Context } from "../types";
import { usageError } from "./usage-error";

/** Reads a word of the command line by its place, such as the id a command works on. */
export function readArgument({ parsed }: Context, place: number): string {
  const value = parsed.positionals[place];
  if (value === undefined || value === "") throw usageError("Missing argument");
  return value;
}
