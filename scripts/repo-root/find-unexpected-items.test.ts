import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ALLOWED_ROOT_ITEMS } from "./allowed-root-items.ts";
import { findUnexpectedItems } from "./find-unexpected-items.ts";

await describe("the repo root check", async () => {
  await it("accepts every item of the standard layout", () => {
    assert.deepEqual(findUnexpectedItems([...ALLOWED_ROOT_ITEMS]), []);
    assert.deepEqual(findUnexpectedItems(["backend/any/depth.ts", ".github/new.md"]), []);
  });

  await it("refuses any other root file or folder, also one that looks like an allowed one", () => {
    for (const file of ["AGENTS.md", "src/a.ts", "vite.config.ts", ".env", "Backend/a.ts"]) {
      assert.deepEqual(findUnexpectedItems([file, "README.md"]), [file.split("/")[0]], file);
    }
  });

  await it("refuses names that every object has", () => {
    assert.deepEqual(findUnexpectedItems(["constructor", "toString/a.ts"]), [
      "constructor",
      "toString",
    ]);
  });
});
