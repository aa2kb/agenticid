import { expect, it } from "vitest";

import { jsonObject } from "./json-object";

it("reads a stored object and is empty for everything else", () => {
  expect(jsonObject('{"a":1}')).toEqual({ a: 1 });
  for (const text of ["[1]", "null", "3", "{oops"]) expect(jsonObject(text)).toEqual({});
});
