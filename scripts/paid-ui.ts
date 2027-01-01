/**
 * Stops paid interface code from reaching the public repo. The private inventory exports only one-way fingerprints;
 * new or modified components are also refused by their path and registry names.
 */
import { execFileSync } from "node:child_process";
import { lstatSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { checkConsoleFolder } from "./console-files/check-console-folder.ts";
import { findViolation } from "./paid-code/find-violation.ts";
import fingerprints from "./paid-code/fingerprints.json" with { type: "json" };

const smallestInventory = 400;
// The repo root, whatever folder the script runs from.
process.chdir(join(import.meta.dirname, ".."));

const isComplete = new Set(fingerprints).size >= smallestInventory;
if (!isComplete || fingerprints.some((hash) => !/^[a-f0-9]{64}$/.test(hash))) {
  throw new Error("Invalid inventory");
}

const files = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" })
  .split("\0")
  .filter(Boolean);
if (files.some((file) => file.startsWith("frontend/"))) checkConsoleFolder("frontend");

for (const file of files) {
  const reason = lstatSync(file).isFile()
    ? findViolation(file, readFileSync(file))
    : "special file";
  if (reason !== undefined) {
    console.error(file, reason);
    process.exitCode = 1;
  }
}
console.log("Checked", files.length, "paths against", fingerprints.length, "fingerprints");
