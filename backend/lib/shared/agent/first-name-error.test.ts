import { expect, it } from "vitest";

import { firstNameError } from "./first-name-error";

it("accepts a name of up to 40 characters", () => {
  expect(firstNameError("Zoë")).toBeNull();
  expect(firstNameError(` ${"a".repeat(40)} `)).toBeNull();
});

it.each([
  ["", "Enter a first name"],
  ["  ", "Enter a first name"],
  ["Bil\nling", "First name cannot have line breaks"],
  ["a".repeat(41), "First name can have at most 40 characters"],
])("refuses %j", (name, error) => {
  expect(firstNameError(name)).toBe(error);
});
