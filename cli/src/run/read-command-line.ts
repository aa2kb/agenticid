import { listGlobalFlags } from "../flags/list-global-flags";
import { usageError } from "../flags/usage-error";
import type { Command, Parsed } from "../types";
import { findCommand } from "./find-command";
import { parseArguments } from "./parse-arguments";

const NAME_LENGTH = 2;

/** A command with the arguments and flags it was given. */
export type CommandLine = { command: Command; parsed: Parsed };

function checkPositionals({ path, positionals }: Command, given: readonly string[]): void {
  const missing = positionals.find(({ required }, i) => required === true && i >= given.length);
  if (missing) {
    throw usageError(`Missing <${missing.name}>. Run \`agenticid help ${path.join(" ")}\``);
  }
  const extra = given[positionals.length];
  if (extra !== undefined) throw usageError(`Unexpected argument "${extra}"`);
}

/** Reads which command was typed, with its arguments and flags. */
export function readCommandLine(commands: readonly Command[], words: string[]): CommandLine {
  const { command, rest } = findCommand(commands, words);
  if (!command) {
    const typed = words.filter((word) => !word.startsWith("-")).slice(0, NAME_LENGTH);
    throw usageError(`Unknown command "${typed.join(" ")}". Run \`agenticid help\``);
  }
  const parsed = parseArguments(rest, [...command.flags, ...listGlobalFlags(command.flags)]);
  checkPositionals(command, parsed.positionals);
  return { command, parsed };
}
