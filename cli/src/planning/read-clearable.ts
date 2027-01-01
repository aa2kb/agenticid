import { readText } from "../flags/read-text";
import type { Context } from "../types";

const NOTHING = /^(?:none|unassigned|)$/iu;

/** Reads a flag that a word such as `none` clears: null then. */
export function readClearable(context: Context, name: string): string | null | undefined {
  const value = readText(context, name);
  return value !== undefined && NOTHING.test(value) ? null : value;
}
