import { expect, it } from "vitest";

import { readIndexSpec } from "./index-spec";

it("reads a stored definition and leaves out what it does not know", () => {
  const spec = { kind: "drive", instance: "i1", workspaceId: "ws_1", bucket: "b1" };
  expect(readIndexSpec(JSON.stringify({ ...spec, previous: "i0" }))).toEqual(spec);
});

it("refuses a definition that is not whole", () => {
  expect(() => readIndexSpec("")).toThrow(SyntaxError);
  expect(() => readIndexSpec('{"kind":"drive","instance":"i1"}')).toThrow(/workspaceId/);
});
