import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, lstatSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

import { inspect } from "./console-output.mjs";
import fingerprints from "./paid-ui-hashes.json" with { type: "json" };

// Private inventory exports only one-way fingerprints. Also reject new or
// modified components by installation path and registry identifiers.
const hashes = new Set(fingerprints);
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const vendors =
  /[@]reui\b|@react-?bits(?:-pro|-starter)?\b|(?:pro\.)?reactbits\.dev|reui\.io\/(?:r|registry)|reui[-_ ](?:premium|ultimate|pro)|reui\.io\/(?:premium|blocks)|react[-_ ]?bits[-_ ]pro|template[s]?\/(?:genai|agentframe)\b/i;
const docsViews = new Set([
  "docs/src/app/(docs)/[[...slug]]/page.tsx",
  "docs/src/app/(docs)/layout.tsx",
  "docs/src/app/global.css",
  "docs/src/app/layout.tsx",
  "docs/src/app/not-found.tsx",
  "docs/src/components/mdx.tsx",
  "docs/src/components/provider.tsx",
  "docs/src/components/search.tsx",
  "docs/src/lib/layout.shared.tsx",
]);

export function violation(file, bytes) {
  const path = file.replaceAll("\\", "/");
  if (path.startsWith("frontend/") && !path.split("/").includes("..")) return;
  if (
    /(^|\/)(ui-registry\.json|components\.json|reui(-premium)?|react-?bits(-pro|-starter)?|pikaicons\.json|src\/(templates|reui|hooks)|components\/(blocks|icons|ui)|ports?\/agentframe)(\/|$)/i.test(
      path,
    ) ||
    (/\.(tsx|jsx|css|vue|svelte)$/i.test(path) && !docsViews.has(path)) ||
    (path.startsWith("backend/pages/") && !path.endsWith(".server.ts"))
  ) {
    return "interface source";
  }
  const text = bytes.toString("utf8");
  if (vendors.test(path) || vendors.test(text)) return "registry identifier";
  if (hashes.has(digest(bytes)) || hashes.has(digest(text.replaceAll(/\s+/g, "")))) {
    return "registered file";
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.chdir(fileURLToPath(new URL("..", import.meta.url))); // the repo root, whatever folder it runs from
  if (hashes.size < 400 || fingerprints.some((h) => !/^[a-f0-9]{64}$/.test(h))) {
    throw new Error("Invalid inventory");
  }
  const files = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" })
    .split("\0")
    .filter(Boolean);
  if (files.some((f) => f.startsWith("frontend/"))) inspect("frontend");
  for (const file of files) {
    const reason = lstatSync(file).isFile() ? violation(file, readFileSync(file)) : "special file";
    if (reason) {
      console.error(file, reason);
      process.exitCode = 1;
    }
  }
  console.log("Checked", files.length, "paths against", hashes.size, "fingerprints");
}
