import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { lstatSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import fonts from "./console-fonts.json" with { type: "json" };

export function checkFile(name, bytes) {
  assert.match(
    name,
    /^(index\.html|config\.json|licenses\.txt|assets\/[\w.-]+-[\w-]{8}\.(js|css|woff2?))$/,
  );
  assert.ok(bytes.length && !/\.map(?:\.|$)/i.test(name), "Forbidden map or empty file");
  if (/\.woff2?$/.test(name)) {
    assert.equal(bytes.subarray(0, 4).toString(), name.endsWith(".woff2") ? "wOF2" : "wOFF");
    const family = fonts[createHash("sha256").update(bytes).digest("hex")];
    assert.ok(family && name.startsWith(`assets/${family}-`), "Unapproved standalone font");
  }
  const contents = bytes.toString();
  if (
    /sourceMappingURL|sourceURL\s*=|sourcesContent|(?:pk|sk)_(?:live|test)_[\w-]{10}|ia_live_[a-z0-9]{12}|agenticid\.cloud|BEGIN [A-Z ]*PRIVATE KEY|\/Users\/|\/home\/runner\//i.test(
      contents,
    )
  ) {
    throw new Error(`Source map, private path or deployment value in ${name}`);
  }
  if (name === "config.json") {
    assert.deepEqual(JSON.parse(contents), {
      apiUrl: "http://127.0.0.1:5197",
      clerkPublishableKey: "",
      siteUrl: "",
      mailDomain: "",
    });
  }
  if (name.endsWith(".css")) assert.ok(!contents.includes("/*"));
  if (name.endsWith(".js")) assert.ok(!/^\s*\/\/|\/\*[!*]/m.test(contents));
  if (name === "index.html") {
    assert.ok(!contents.includes("<!--") && /src="\/assets\/index-[\w-]+\.js"/.test(contents));
  }
}

export function inspect(root) {
  const manifest = {};
  assert.ok(lstatSync(root).isDirectory());
  const names = readdirSync(root)
    .filter((name) => name !== "README.md")
    .sort();
  assert.deepEqual(names, ["assets", "config.json", "index.html", "licenses.txt"]);
  assert.ok(lstatSync(join(root, "assets")).isDirectory());
  const assets = readdirSync(join(root, "assets"))
    .sort()
    .map((name) => `assets/${name}`);
  assert.ok(
    assets.some((name) => name.endsWith(".js")) && assets.some((name) => name.endsWith(".css")),
  );
  for (const name of [...names.slice(1), ...assets]) {
    const path = join(root, name);
    assert.ok(lstatSync(path).isFile());
    const bytes = readFileSync(path);
    checkFile(name, bytes);
    manifest[name] = createHash("sha256").update(bytes).digest("hex");
  }
  console.log(
    "Verified",
    Object.keys(manifest).length,
    "compiled files. Zero maps, mapping directives or deployment settings.",
  );
  return manifest;
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) inspect(process.argv[2] ?? "frontend");
