import { expect, it } from "vitest";

import { dailySeries } from "./daily-series";
import { CHART_DAYS } from "./stats";

it("gives every day of the chart a count, oldest first", () => {
  const series = dailySeries(
    [
      { day: 100, count: 4 },
      { day: 87, count: 1 },
      { day: 86, count: 9 },
    ],
    100,
  );
  expect(series).toHaveLength(CHART_DAYS);
  expect(series.at(0)).toBe(1);
  expect(series.at(-1)).toBe(4);
  expect(series.slice(1, -1)).toEqual(Array.from({ length: CHART_DAYS - 2 }, () => 0));
});
