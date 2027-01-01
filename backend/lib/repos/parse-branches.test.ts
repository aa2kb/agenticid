import { expect, it } from "vitest";

import { parseBranches } from "./parse-branches";

const sha = "a1".repeat(20);

const packet = (line: string): string =>
  `${(line.length + 4).toString(16).padStart(4, "0")}${line}`;

const branchesIn = (text: string): ReturnType<typeof parseBranches> =>
  parseBranches(new TextEncoder().encode(text));

it("reads the branches and skips tags, other refs and the pauses between lines", () => {
  const advertisement = [
    packet("# service=git-upload-pack\n"),
    "0000",
    packet(`${sha} HEAD\0side-band-64k agent=git\n`),
    packet(`${sha} refs/heads/main\n`),
    packet(`${sha} refs/heads/fix/login\n`),
    packet(`${sha} refs/tags/v1\n`),
    "0000",
  ].join("");
  expect(branchesIn(advertisement)).toEqual([
    { name: "main", sha },
    { name: "fix/login", sha },
  ]);
});

it("stops at what is not a line of the protocol", () => {
  expect(branchesIn("")).toEqual([]);
  expect(branchesIn("<html>not Git</html>")).toEqual([]);
  expect(branchesIn(`${packet(`${sha} refs/heads/main\n`)}zzzz`)).toEqual([{ name: "main", sha }]);
});
