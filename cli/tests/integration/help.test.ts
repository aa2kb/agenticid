import { expect, it } from "vitest";

import { commands } from "../../src/commands";
import { describeCommands } from "../../src/help/describe-commands";
import { VERSION } from "../../src/version";
import { createTerminal } from "../support/create-terminal";

const paths = commands.map((command) => command.path.join(" "));

it("prints top-level help with every command", async () => {
  const terminal = createTerminal();
  expect(await terminal.run("")).toBe(0);
  for (const path of paths) expect(terminal.out()).toContain(path);
  expect(terminal.out()).toContain("Exit codes");
});

it.each(commands.map((command) => [command.path.join(" "), command] as const))(
  "`%s --help` shows usage, flags and an example",
  async (path, { example, flags }) => {
    for (const line of [`${path} --help`, `help ${path}`]) {
      const terminal = createTerminal();
      expect(await terminal.run(line)).toBe(0);
      expect(terminal.out()).toContain(`Usage: agenticid ${path}`);
      expect(terminal.out()).toContain("--json");
      expect(terminal.out()).toContain(example.split("\n").join("\n  "));
      for (const flag of flags) expect(terminal.out()).toContain(`--${flag.name}`);
    }
  },
);

it("lists a group's commands", async () => {
  const terminal = createTerminal();
  expect(await terminal.run("mail")).toBe(0);
  expect(terminal.out()).toContain("mail send");
});

it("prints the whole tree as JSON that matches the commands", async () => {
  const terminal = createTerminal();
  expect(await terminal.run("commands")).toBe(0);
  expect(terminal.json()).toEqual(describeCommands(commands, VERSION));
  const { commands: printed } = terminal.json() as { commands: readonly { name: string }[] };
  expect(printed.map((command) => command.name)).toEqual(paths);
});

it("prints the version", async () => {
  const terminal = createTerminal();
  expect(await terminal.run("version")).toBe(0);
  expect(terminal.json()).toEqual({ version: VERSION });
});
