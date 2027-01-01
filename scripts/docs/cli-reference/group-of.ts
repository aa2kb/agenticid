import { commands } from "../../../cli/src/commands";
import type { Command } from "../../../cli/src/types";

const general = "general";

/** `mail list` belongs to the group `mail`; a command that stands alone (`login`, `whoami`) goes to "general". */
export function groupOf({ path }: Command): string {
  const [first = general] = path;
  const hasFamily = commands.filter((command) => command.path[0] === first).length > 1;
  return path.length > 1 || hasFamily ? first : general;
}
