import { expect, it } from "vitest";

import { nameError } from "./name-error";

it("accepts 2 to 60 characters", () => {
  expect(nameError(" A ")).toBe("Name needs at least 2 characters");
  expect(nameError("a".repeat(61))).toBe("Name can have at most 60 characters");
  expect(nameError("Acme")).toBeNull();
});
