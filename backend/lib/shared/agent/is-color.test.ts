import { expect, it } from "vitest";

import { AVATAR_COLORS } from "./avatar";
import { isColor } from "./is-color";

it("knows every colour an avatar can have", () => {
  expect(AVATAR_COLORS.every((known) => isColor(known))).toBe(true);
});

it.each(["", "square", "ambers", "AMBER"])("refuses %j", (value) => {
  expect(isColor(value)).toBe(false);
});
