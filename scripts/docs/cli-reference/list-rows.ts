import { commands } from "../../../cli/src/commands";
import type { Command } from "../../../cli/src/types";
import { escapeCell } from "./escape-cell";
import { groupOf } from "./group-of";
import { nameCommand } from "./name-command";

const anchorOf = (command: Command): string =>
  nameCommand(command)
    .replaceAll(/[^a-z0-9]+/gi, "-")
    .toLowerCase()
    .replaceAll(/^-|-$/g, "");

function describeRow(command: Command): string {
  const address = `/cli/${groupOf(command)}#${anchorOf(command)}`;
  return `| [\`${nameCommand(command)}\`](${address}) | ${escapeCell(command.summary)} |`;
}

/** The table rows of every command, each with a link to its section. */
export const listRows = (): string => commands.map((command) => describeRow(command)).join("\n");
