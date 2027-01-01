import type { Context } from "../types";

/** Reads a flag that may be repeated. It is empty when the flag was not given. */
export function readList({ parsed }: Context, name: string): readonly string[] {
  const value = parsed.flags[name];
  return Array.isArray(value) ? value : [];
}
