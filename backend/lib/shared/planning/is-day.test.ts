import { expect, it } from "vitest";

import { isDay } from "./is-day";

it("accepts only real days written YYYY-MM-DD", () => {
  expect(isDay("2026-12-14")).toBe(true);
  expect(isDay("2028-02-29")).toBe(true);
  for (const value of [
    "",
    "2026-02-31",
    "2026-13-01",
    "0050-01-01",
    "14-12-2026",
    "2026-12-14T10:00",
  ]) {
    expect(isDay(value), value).toBe(false);
  }
});
