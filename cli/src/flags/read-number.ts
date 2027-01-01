import type { Context } from "../types";

/** Reads a number flag, or undefined when it was not given. */
export function readNumber({ parsed }: Context, name: string): number | undefined {
  const value = parsed.flags[name];
  return typeof value === "number" ? value : undefined;
}
