import { cli, cliText } from "../../../../support/teams-world";

/** One `databases` command: its words separated by spaces, then the words that hold a space themselves. */
export function databasesCli(
  who: { key: string },
  line: string,
  ...more: string[]
): ReturnType<typeof cli> {
  return cli(who, "databases", ...line.split(" "), ...more);
}

/** What the same command prints on a terminal. */
export function databasesText(who: { key: string }, line: string): Promise<string> {
  return cliText(who, "databases", ...line.split(" "));
}
