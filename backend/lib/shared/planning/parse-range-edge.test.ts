import { expect, it } from "vitest";

import { parseRangeEdge } from "./parse-range-edge";

it("starts a day at midnight in the calendar's zone", () => {
  expect(parseRangeEdge("2026-12-14")).toEqual(new Date("2026-12-13T20:00:00Z"));
  expect(parseRangeEdge("2026-12-14T10:00")).toEqual(new Date("2026-12-14T06:00:00Z"));
  expect(parseRangeEdge("2026-02-31")).toBeNull();
});
