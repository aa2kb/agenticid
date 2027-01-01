import type { Command, Flag, Positional } from "../types";

type Described = {
  name: string;
  summary: string;
  example: string;
  arguments: (Positional & { required: boolean })[];
  flags: Pick<Flag, "name" | "type" | "description">[];
  needsSignIn: boolean;
};

type CommandTree = {
  name: string;
  version: string;
  summary: string;
  exitCodes: Readonly<Record<number, string>>;
  commands: Described[];
};

const EXIT_CODES = { 0: "ok", 1: "usage", 2: "sign-in needed", 3: "API refused", 4: "network" };

function describeOne({ path, summary, example, positionals, flags, auth }: Command): Described {
  return {
    name: path.join(" "),
    summary,
    example,
    arguments: positionals.map(({ name, description, required }) => ({
      name,
      description,
      required: required === true,
    })),
    flags: flags.map(({ name, type, description }) => ({ name, type, description })),
    needsSignIn: auth === true,
  };
}

/** Describes every command for a program to read: what `agenticid commands` prints. */
export function describeCommands(commands: readonly Command[], version: string): CommandTree {
  return {
    name: "agenticid",
    version,
    summary: "Email and identity for AI agents",
    exitCodes: EXIT_CODES,
    commands: commands.map((command) => describeOne(command)),
  };
}
