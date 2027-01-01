import type { Context } from "../types";
import { readFilledText } from "./read-filled-text";
import { usageError } from "./usage-error";

/** Reads a text flag the command cannot do without. */
export function requireText(context: Context, name: string): string {
  const value = readFilledText(context, name);
  if (value === undefined) throw usageError(`--${name} is required`);
  return value;
}
