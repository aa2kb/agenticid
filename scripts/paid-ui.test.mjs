import { test } from "node:test";
import assert from "node:assert/strict";
import { violation } from "./paid-ui.mjs";

test("rejects nested registries, blocks, ports, renamed registry imports and new views", () => {
  for (const path of ["other/ui-registry.json","src/components/icons/x.ts","a.jsx","docs-site/src/components/new.tsx","src/templates/new/index.ts","pages/index.ts"]) {
    assert.ok(violation(path, Buffer.from("")));
  }
  for (const id of ["@"+"reui/icons/default/x","@"+"reactbits-"+"pro/blog-13","pro."+"reactbits"+".dev/r/x","template/"+"agentframe"]) {
    assert.ok(violation("other.ts", Buffer.from(id)));
  }
  assert.equal(violation("pages/app/tasks.server.ts", Buffer.from("export {}")), undefined);
});
