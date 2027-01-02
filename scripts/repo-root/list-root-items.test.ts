import assert from "node:assert/strict";
import { it } from "node:test";

import { listRootItems } from "./list-root-items.ts";

await it("names each root file and folder once, sorted", () => {
  const files = ["scripts/a.ts", "README.md", "backend/lib/a.ts", "backend/lib/b.ts"];
  assert.deepEqual(listRootItems(files), ["README.md", "backend", "scripts"]);
  assert.deepEqual(listRootItems([]), []);
});
