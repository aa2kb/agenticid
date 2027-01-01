import { writeCommandHelp } from "../help/write-command-help";
import { writeGroupHelp } from "../help/write-group-help";
import { writeTopHelp } from "../help/write-top-help";
import type { Command } from "../types";
import { findCommand } from "./find-command";

const GROUPS: ReadonlySet<string> = new Set([
  "console",
  "config",
  "mail",
  "agents",
  "keys",
  "mcp",
  "teams",
  "drive",
  "databases",
  "repos",
]);

/** What was typed, without the words that ask for help, and whether there were such words. */
type Question = { words: string[]; isAsked: boolean };

/** The help page a command line asks for, if it asks for one. */
export function findHelp(commands: readonly Command[], question: Question): string | undefined {
  const { words, isAsked } = question;
  const [group] = words;
  if (group === undefined) return writeTopHelp(commands);
  const { command } = findCommand(commands, words);
  if (command) return isAsked ? writeCommandHelp(command) : undefined;
  const isGroup = GROUPS.has(group) && (words.length === 1 || isAsked);
  return isGroup ? writeGroupHelp(group, commands) : undefined;
}
