import type { Context } from "../types";

/** Reads a text flag, or undefined when it was not given. */
export function readText({ parsed }: Context, name: string): string | undefined {
  const value = parsed.flags[name];
  return typeof value === "string" ? value : undefined;
}
