import type { Context } from "../types";

/** Reads a flag that may be given, given as --no-x, or left out. */
export function readSwitch({ parsed }: Context, name: string): boolean | undefined {
  const value = parsed.flags[name];
  return typeof value === "boolean" ? value : undefined;
}
