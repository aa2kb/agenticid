import { expect, it } from "vitest";

import { AVATAR_EYES } from "./avatar";
import { isEyes } from "./is-eyes";

it("knows every kind of eyes an avatar can have", () => {
  expect(AVATAR_EYES.every((known) => isEyes(known))).toBe(true);
});

it.each(["", "square", "relaxeds", "RELAXED"])("refuses %j", (value) => {
  expect(isEyes(value)).toBe(false);
});
