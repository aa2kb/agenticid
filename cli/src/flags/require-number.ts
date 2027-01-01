import type { Context } from "../types";
import { readNumber } from "./read-number";
import { usageError } from "./usage-error";

/**
 * Reads a number the command cannot do without, such as the version an update replaces. It is checked before anything
 * is sent, so an update never replaces a newer one by accident.
 */
export function requireNumber(context: Context, name: string, message: string): number {
  const value = readNumber(context, name);
  if (value === undefined) throw usageError(`--${name} is required: ${message}`);
  return value;
}
