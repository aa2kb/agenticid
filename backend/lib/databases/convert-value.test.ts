import { expect, it } from "vitest";

import { convertValue } from "./convert-value";

it("keeps a value whose type does not change, and an empty one", () => {
  expect(convertValue("integer", "integer", 5)).toBe(5);
  expect(convertValue("integer", "short_text", null)).toBeNull();
});

it("reads whole numbers out of text and decimals, and leaves the rest for the new type to refuse", () => {
  expect(convertValue("short_text", "integer", "-12")).toBe(-12);
  expect(convertValue("decimal", "integer", "12.00")).toBe(12);
  expect(convertValue("decimal", "integer", "12.50")).toBe("12.50");
  expect(convertValue("checkbox", "integer", true)).toBe(true);
});

it("converts between text, decimals, checkboxes, dates and times", () => {
  expect(convertValue("integer", "decimal", 3)).toBe("3");
  expect(convertValue("checkbox", "decimal", false)).toBe(false);
  expect(convertValue("short_text", "checkbox", "true")).toBe(true);
  expect(convertValue("short_text", "checkbox", "false")).toBe(false);
  expect(convertValue("short_text", "checkbox", "yes")).toBe("yes");
  expect(convertValue("date", "timestamp", "2026-01-02")).toBe("2026-01-02T00:00:00Z");
  expect(convertValue("timestamp", "date", "2026-01-02T03:04:05Z")).toBe("2026-01-02");
  expect(convertValue("integer", "timestamp", 7)).toBe(7);
  expect(convertValue("checkbox", "short_text", true)).toBe("true");
});
