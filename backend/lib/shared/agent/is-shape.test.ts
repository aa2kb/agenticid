import { expect, it } from "vitest";

import { AVATAR_SHAPES } from "./avatar";
import { isShape } from "./is-shape";

it("knows every shape an avatar can have", () => {
  expect(AVATAR_SHAPES.every((known) => isShape(known))).toBe(true);
});

it.each(["", "square", "clouds", "CLOUD"])("refuses %j", (value) => {
  expect(isShape(value)).toBe(false);
});
