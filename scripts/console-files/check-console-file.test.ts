import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { checkConsoleFile } from "./check-console-file.ts";

await describe("the compiled console's file check", async () => {
  await it("accepts a compiled script", () => {
    assert.doesNotThrow(() => {
      checkConsoleFile("assets/test-12345678.js", Buffer.from("export{}"));
    });
  });

  await it("refuses source files and source maps", () => {
    for (const name of ["page.tsx", "assets/test-12345678.js.map", "assets/source.js"]) {
      assert.throws(() => {
        checkConsoleFile(name, Buffer.from("x"));
      }, name);
    }
  });

  await it("refuses mapping directives, keys, addresses and comments", () => {
    for (const value of [
      "//# sourceMappingURL=data:,",
      ["pk", "test", "X".repeat(30)].join("_"),
      "https://app.agenticid.cloud",
      "/** original */",
    ]) {
      assert.throws(() => {
        checkConsoleFile("assets/test-12345678.js", Buffer.from(value));
      }, value);
    }
  });

  await it("refuses raw pictures and unknown fonts", () => {
    for (const [extension, signature] of [
      ["svg", "<svg/>"],
      ["woff", "wOFF"],
      ["woff2", "wOF2"],
    ] as const) {
      assert.throws(() => {
        checkConsoleFile(`assets/unknown-12345678.${extension}`, Buffer.from(signature));
      }, extension);
    }
  });
});
