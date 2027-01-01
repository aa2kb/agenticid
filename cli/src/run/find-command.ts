import type { Command } from "../types";

const LONGEST_NAME = 3;

type Found = { command: Command | undefined; rest: string[] };

/** Finds the command that the first words name, the longest name first, and the words behind it. */
export function findCommand(commands: readonly Command[], words: string[]): Found {
  for (let length = LONGEST_NAME; length > 0; length--) {
    const name = words.slice(0, length).join(" ");
    const command = commands.find(({ path }) => path.length === length && path.join(" ") === name);
    if (command) return { command, rest: words.slice(length) };
  }
  return { command: undefined, rest: words };
}
