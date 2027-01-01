import type { Context } from "../types";

/** Whether a yes/no flag was given. */
export function isOn({ parsed }: Context, name: string): boolean {
  return parsed.flags[name] === true;
}
