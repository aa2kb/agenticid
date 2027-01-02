import { expect, it } from "vitest";

import { validDate } from "./valid-date";

it("reads a moment in milliseconds", () => {
  expect(validDate(1)).toEqual(new Date(1));
  expect(validDate(8_640_000_000_000_000).getTime()).toBe(8_640_000_000_000_000);
});

it.each([0, -1, 1.5, Number.NaN, 8_640_000_000_000_001, Number.MAX_SAFE_INTEGER + 1])(
  "refuses %d",
  (moment) => {
    expect(() => validDate(moment)).toThrow("Missing event time");
  },
);
