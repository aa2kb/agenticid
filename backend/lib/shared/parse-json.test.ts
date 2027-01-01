import { expect, it } from "vitest";

import { parseJson } from "./parse-json";

it("reads any JSON value and answers undefined for other text", () => {
  expect(parseJson('{"a":1}')).toEqual({ a: 1 });
  expect(parseJson("null")).toBeNull();
  expect(parseJson("{oops")).toBeUndefined();
  expect(parseJson("")).toBeUndefined();
});
