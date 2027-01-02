import { expect, it } from "vitest";

import { lastNameError } from "./last-name-error";

it("accepts a last name, or none", () => {
  expect(lastNameError("Billing", "Bot")).toBeNull();
  expect(lastNameError("Billing", "")).toBeNull();
});

it.each([
  ["Billing", "Bo\tt", "Last name cannot have line breaks"],
  ["Billing", "b".repeat(41), "Last name can have at most 40 characters"],
  ["a".repeat(40), "b".repeat(40), "The full name can have at most 80 characters"],
])("refuses %j with %j", (first, last, error) => {
  expect(lastNameError(first, last)).toBe(error);
});
