import { expect, it } from "vitest";

import { jsonList } from "./json-list";

it("reads a stored list and is empty for everything else", () => {
  expect(jsonList("[1,2]")).toEqual([1, 2]);
  for (const text of ['{"a":1}', "null", "3", "[oops"]) expect(jsonList(text)).toEqual([]);
});
