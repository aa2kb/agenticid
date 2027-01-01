import type { Command } from "../types";
import { VERSION } from "../version";
import { drawCommandList } from "./draw-command-list";
import { FOOTER } from "./footer";

/** The main help page: every command. */
export function writeTopHelp(commands: readonly Command[]): string {
  return `agenticid ${VERSION}: email for AI agents

Usage: agenticid <command> [arguments] [flags]

Commands:
${drawCommandList(commands)}

Run \`agenticid help <command>\` for the flags and an example.

${FOOTER}
`;
}
