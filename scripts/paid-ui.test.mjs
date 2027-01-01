import assert from "node:assert/strict";
import { test } from "node:test";

import { violation } from "./paid-ui.mjs";

test("rejects nested registries, blocks, ports, renamed registry imports and new views", () => {
  for (const path of [
    "other/ui-registry.json",
    "src/components/icons/x.ts",
    "a.jsx",
    "docs/src/components/new.tsx",
    "src/templates/new/index.ts",
    "backend/pages/index.ts",
  ]) {
    assert.ok(violation(path, Buffer.from("")));
  }
  for (const id of [
    "@" + "reui/icons/default/x",
    "@" + "reactbits-" + "pro/blog-13",
    "pro." + "reactbits" + ".dev/r/x",
    "template/" + "agentframe",
  ]) {
    assert.ok(violation("other.ts", Buffer.from(id)));
  }
  assert.equal(violation("backend/pages/app/tasks.server.ts", Buffer.from("export {}")), undefined);
});

import { checkFile } from "./console-output.mjs";

test("only the root compiled directory has a separate artifact policy", () => {
  assert.equal(violation("frontend/assets/theme-12345678.css", Buffer.from("x{}")), undefined);
  for (const name of ["x/frontend/x.css", "frontend/../x.css", "frontend-copy/view.tsx"]) {
    assert.ok(violation(name, Buffer.from("x")));
  }
  for (const name of ["page.tsx", "assets/test-12345678.js.map", "assets/source.js"]) {
    assert.throws(() => checkFile(name, Buffer.from("x")));
  }
  for (const value of [
    "//# sourceMappingURL=data:,",
    `pk_` + `test_${"X".repeat(30)}`,
    "https://app.agenticid.cloud",
    "/** original */",
  ]) {
    assert.throws(() => checkFile("assets/test-12345678.js", Buffer.from(value)));
  }
});

test("raw pictures and unrecognized font data cannot ship in console assets", () => {
  for (const [ext, magic] of [
    ["svg", "<svg/>"],
    ["woff", "wOFF"],
    ["woff2", "wOF2"],
  ]) {
    assert.throws(() => checkFile(`assets/unknown-12345678.${ext}`, Buffer.from(magic)));
  }
});
