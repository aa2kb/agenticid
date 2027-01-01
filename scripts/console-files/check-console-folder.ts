import assert from "node:assert/strict";
import { lstatSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { checkConsoleFile } from "./check-console-file.ts";

function listAssets(root: string): readonly string[] {
  const folder = join(root, "assets");
  assert.ok(lstatSync(folder).isDirectory());
  const assets = readdirSync(folder).map((name) => `assets/${name}`);
  assert.ok(assets.some((name) => name.endsWith(".js")));
  assert.ok(assets.some((name) => name.endsWith(".css")));
  return assets;
}

function listFiles(root: string): readonly string[] {
  assert.ok(lstatSync(root).isDirectory());
  const names = readdirSync(root).filter((name) => name !== "README.md");
  assert.deepEqual(names.toSorted(), ["assets", "config.json", "index.html", "licenses.txt"]);
  return [...names.filter((name) => name !== "assets"), ...listAssets(root)];
}

/** Checks every file of the compiled console and returns how many there are. */
export function checkConsoleFolder(root: string): number {
  const files = listFiles(root);
  for (const name of files) {
    const path = join(root, name);
    assert.ok(lstatSync(path).isFile());
    checkConsoleFile(name, readFileSync(path));
  }
  return files.length;
}
