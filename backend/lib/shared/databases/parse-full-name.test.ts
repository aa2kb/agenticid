import { expect, it } from "vitest";

import { FIELD_TYPES, SUFFIX } from "./field-types";
import { fullName } from "./full-name";
import { parseFullName } from "./parse-full-name";

it("joins and splits the full key with one fixed suffix per type", () => {
  expect(new Set(Object.values(SUFFIX)).size).toBe(FIELD_TYPES.length);
  for (const type of FIELD_TYPES) {
    const key = fullName("some_field", type);
    expect(key).toBe(`some_field__${SUFFIX[type]}`);
    expect(parseFullName(key)).toEqual({ name: "some_field", type });
  }
  expect(parseFullName("some_field")).toBeNull();
  expect(parseFullName("some_field__nope")).toBeNull();
});
