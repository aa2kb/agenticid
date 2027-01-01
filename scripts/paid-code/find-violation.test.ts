import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { findViolation } from "./find-violation.ts";

const empty = Buffer.from("");
/** Keeps the registry names out of this file's own text, which the check reads too. */
const joined = (...parts: readonly string[]): Buffer => Buffer.from(parts.join(""));

await describe("the public repo's paid code check", async () => {
  await it("rejects nested registries, blocks, ports and new views", () => {
    for (const path of [
      "other/ui-registry.json",
      "shared/ui-adapted.json",
      "shared/components/adapted/product/config.ts",
      "backend/src/components/adapted/theme/data.json",
      String.raw`components\adapted\product\other.ts`,
      "src/components/icons/x.ts",
      "a.jsx",
      "docs/src/components/new.tsx",
      "src/templates/new/index.ts",
      "backend/pages/index.ts",
    ]) {
      assert.ok(findViolation(path, empty), path);
    }
  });

  await it("rejects registry imports in a file with another name", () => {
    for (const text of [
      joined("@", "reui/icons/default/x"),
      joined("@", "reactbits-", "pro/blog-13"),
      joined("pro.", "reactbits", ".dev/r/x"),
      joined("template/", "agentframe"),
      joined("components/adapted/", "genai/widgets"),
    ]) {
      assert.equal(findViolation("other.ts", text), "registry identifier");
    }
  });

  await it("accepts page data and only the root folder of compiled files", () => {
    const style = Buffer.from("x{}");
    assert.equal(
      findViolation("backend/pages/app/tasks.server.ts", joined("export {}")),
      undefined,
    );
    assert.equal(findViolation("frontend/assets/theme-12345678.css", style), undefined);
    for (const name of ["x/frontend/x.css", "frontend/../x.css", "frontend-copy/view.tsx"]) {
      assert.ok(findViolation(name, style), name);
    }
  });
});
