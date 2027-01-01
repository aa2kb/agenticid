import { listGlobalFlags } from "../flags/list-global-flags";
import type { Command, Flag, Positional } from "../types";

const WIDTH = 30;

const VALUES: Readonly<Record<Flag["type"], string>> = {
  boolean: "",
  list: " <a,b>",
  repeat: " <text>…",
  number: " <n>",
  string: " <text>",
};

function describeFlag({ name, type, description, short }: Flag): string {
  const letter = short === undefined ? "    " : `-${short}, `;
  return `  ${`${letter}--${name}${VALUES[type]}`.padEnd(WIDTH)}${description}`;
}

function describeArgument({ name, description }: Positional): string {
  return `  ${`<${name}>`.padEnd(WIDTH)}${description}`;
}

function writeUsage({ path, positionals }: Command): string {
  const words = positionals.map(({ name, required }) =>
    required === true ? `<${name}>` : `[${name}]`,
  );
  return ["agenticid", ...path, ...words, "[flags]"].join(" ");
}

/** The help page of one command: its arguments, flags and an example. */
export function writeCommandHelp(command: Command): string {
  const { path, summary, positionals, flags, example } = command;
  const listed = positionals.map((positional) => describeArgument(positional)).join("\n");
  const everyFlag = [...flags, ...listGlobalFlags(flags)];
  return `agenticid ${path.join(" ")}: ${summary}

Usage: ${writeUsage(command)}
${positionals.length > 0 ? `\nArguments:\n${listed}\n` : ""}
Flags:
${everyFlag.map((flag) => describeFlag(flag)).join("\n")}

Example:
  ${example.split("\n").join("\n  ")}
`;
}
