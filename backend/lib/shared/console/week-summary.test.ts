import { expect, it } from "vitest";

import { weekSummary } from "./week-summary";

it("compares this week with the week before", () => {
  const before = [1, 0, 0, 0, 0, 0, 2];
  expect(weekSummary([...before, 0, 0, 0, 0, 0, 0, 3])).toBe("3 this week, same as last week");
  expect(weekSummary([...before, 0, 0, 0, 0, 0, 0, 5])).toBe("5 this week, 2 more than last week");
  expect(weekSummary([...before, 0, 0, 0, 0, 0, 0, 1])).toBe("1 this week, 2 fewer than last week");
});
