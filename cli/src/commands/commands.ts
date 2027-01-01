import { describeCommands } from "../help/describe-commands";
import { writeJson } from "../output/write-json";
import type { Command } from "../types";

/** `agenticid commands`. */
export const commandsCommand: Command = {
  path: ["commands"],
  summary: "Print every command, flag and example as JSON",
  example: "agenticid commands | jq '.commands[].name'",
  positionals: [],
  flags: [],
  run: ({ io, commands, version }) => {
    io.out(writeJson(describeCommands(commands, version)));
  },
};
