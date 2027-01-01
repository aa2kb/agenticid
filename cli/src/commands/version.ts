import { showAnswer } from "../output/show-answer";
import type { Command } from "../types";

/** `agenticid version`. */
export const versionCommand: Command = {
  path: ["version"],
  summary: "Print the version",
  example: "agenticid version",
  positionals: [],
  flags: [],
  run: (context) => {
    const { version } = context;
    showAnswer(context, { version }, () => `agenticid ${version}\n`);
  },
};
