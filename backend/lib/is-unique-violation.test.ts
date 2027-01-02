import { expect, it } from "vitest";

import { isUniqueViolation } from "./is-unique-violation";

const refused = Object.assign(new Error("duplicate key value"), { code: "23505" });

it("recognizes a refused duplicate, also inside the error of the query", () => {
  expect(isUniqueViolation(refused)).toBe(true);
  expect(isUniqueViolation(new Error("Failed query", { cause: refused }))).toBe(true);
});

it("leaves every other failure alone, whatever its text says", () => {
  const unavailable = Object.assign(new Error("UNIQUE"), { code: "57P01" });
  expect(isUniqueViolation(unavailable)).toBe(false);
  expect(isUniqueViolation(new Error("unique"))).toBe(false);
  expect(isUniqueViolation("23505")).toBe(false);
});
