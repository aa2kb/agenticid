import type { Command } from "../../../cli/src/types";
import { describeFlag } from "./describe-flag";
import { escapeCell } from "./escape-cell";
import { escapeText } from "./escape-text";
import { listOperations } from "./list-operations";
import { nameCommand } from "./name-command";

function describeArguments({ positionals }: Command): readonly string[] {
  if (positionals.length === 0) return [];
  const rows = positionals.map(({ description, name, required = false }) => {
    const answer = required ? "yes" : "no";
    return `| \`${name}\` | ${answer} | ${escapeCell(description)} |`;
  });
  const head = ["| Argument | Required | Description |", "| --- | --- | --- |"];
  return ["**Arguments**", "", ...head, ...rows, ""];
}

function describeFlags({ flags }: Command): readonly string[] {
  if (flags.length === 0) {
    return ["No flags of its own; every command takes the [global flags](/cli#global-flags).", ""];
  }
  const head = ["| Flag | Type | Description |", "| --- | --- | --- |"];
  const rows = flags.map((flag) => describeFlag(flag));
  const more = "Every command also takes the [global flags](/cli#global-flags).";
  return ["**Flags**", "", ...head, ...rows, "", more, ""];
}

function describeOperations(command: Command): readonly string[] {
  const operations = listOperations(nameCommand(command)).map((operation) => `\`${operation}\``);
  if (operations.length === 0) return [];
  const names = operations.join(", ");
  return [
    `**API equivalent**: ${names}, described in the [API reference](/docs/api-reference).`,
    "",
  ];
}

function describeUsage(command: Command): string {
  const values = command.positionals.map(({ name, required = false }) =>
    required ? `<${name}>` : `[${name}]`,
  );
  return [nameCommand(command), ...values, "[flags]"].join(" ");
}

/** The section of one command: usage, arguments, flags, an example and the matching API operations. */
export function describeCommand(command: Command): string {
  const { auth = false, example, summary } = command;
  const key = auth
    ? "Needs a signed-in key (`agenticid login` or `AGENTICID_API_KEY`)."
    : "Needs no key.";
  const head = [`## \`${nameCommand(command)}\``, "", `${escapeText(summary)}.`, ""];
  const usage = ["```bash", describeUsage(command), "```", "", key, ""];
  const sample = ["**Example**", "", "```bash", example, "```", ""];
  const details = [...describeArguments(command), ...describeFlags(command)];
  return [...head, ...usage, ...details, ...sample, ...describeOperations(command)].join("\n");
}
