import type { Command } from "../types";
import { drawCommandList } from "./draw-command-list";

/** The help page of a group of commands, such as `agenticid mail`. */
export function writeGroupHelp(group: string, commands: readonly Command[]): string {
  return `agenticid ${group}

${drawCommandList(commands.filter(({ path }) => path[0] === group))}

Run \`agenticid help ${group} <command>\` for details.
`;
}
