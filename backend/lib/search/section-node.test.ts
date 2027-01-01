import { expect, it } from "vitest";

import { sectionKey } from "./section-key";
import { sectionNode } from "./section-node";

it("finds the file of a page range, and nothing in another key", () => {
  const node = `nd_${"a1".repeat(16)}`;
  expect(sectionNode(sectionKey(node, { first: 1, last: 100 }))).toBe(node);
  expect(sectionNode(`nodes/${node}`)).toBeUndefined();
  expect(sectionNode(`pdf-text-v1/${node}/0-4.txt`)).toBeUndefined();
});
