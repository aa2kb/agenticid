import type { Command } from "../types";

const GAP = 2;

/** Draws commands with what each one does, one per line. */
export function drawCommandList(commands: readonly Command[]): string {
  const names = commands.map(({ path }) => path.join(" "));
  const width = Math.max(...names.map((name) => name.length)) + GAP;
  return commands
    .map(({ summary }, i) => `  ${(names[i] ?? "").padEnd(width)}${summary}`)
    .join("\n");
}
