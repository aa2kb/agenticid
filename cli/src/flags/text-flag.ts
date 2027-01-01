import type { Flag } from "../types";

/** A flag that takes text. */
export function textFlag(name: string, description: string): Flag {
  return { name, description, type: "string" };
}
