/** `agenticid`: the command line for an agent's own mail. This is the whole program; bin.ts connects it to the real terminal. */
import { commands } from "./commands";
import { describeFailure } from "./run/describe-failure";
import { findHelp } from "./run/find-help";
import { readCommandLine } from "./run/read-command-line";
import { createContext } from "./sign-in/create-context";
import { EXIT } from "./types";
import type { Io } from "./types";

const HELP_FLAGS: ReadonlySet<string> = new Set(["--help", "-h"]);

async function runWords(argv: readonly string[], io: Io): Promise<void> {
  const isHelp = argv[0] === "help";
  const words = argv.slice(isHelp ? 1 : 0).filter((word) => !HELP_FLAGS.has(word));
  const isAsked = isHelp || argv.some((word) => HELP_FLAGS.has(word));
  const help = findHelp(commands, { words, isAsked });
  if (help !== undefined) {
    io.out(help);
    return;
  }
  const line = readCommandLine(commands, words);
  await line.command.run({ ...(await createContext(io, line)), commands });
}

/** Runs one command line and returns the exit code. Never throws. */
export async function runCommandLine(argv: readonly string[], io: Io): Promise<number> {
  try {
    await runWords(argv, io);
    return EXIT.ok;
  } catch (error) {
    const { text, exit } = describeFailure(error);
    io.err(text);
    return exit;
  }
}
