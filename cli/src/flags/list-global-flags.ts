import type { Flag } from "../types";
import { GLOBAL_FLAGS } from "./global-flags";

/** The global flags for one command: a command's own flag of the same name (like a target --agent) wins. */
export function listGlobalFlags(own: readonly Flag[]): Flag[] {
  return GLOBAL_FLAGS.filter(({ name }) => !own.some((flag) => flag.name === name));
}
