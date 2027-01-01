import type { Context } from "../types";
import { readText } from "./read-text";

/** Reads a text flag. An empty one counts as not given. */
export function readFilledText(context: Context, name: string): string | undefined {
  const value = readText(context, name);
  return value === "" ? undefined : value;
}
