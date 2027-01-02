import { WEEK_DAYS } from "./stats";

function sumOf(counts: readonly number[]): number {
  let total = 0;
  for (const count of counts) total += count;
  return total;
}

/** The last seven days of the chart against the days before them. */
export const weekTotals = (days: readonly number[]): { week: number; previous: number } => ({
  week: sumOf(days.slice(-WEEK_DAYS)),
  previous: sumOf(days.slice(0, -WEEK_DAYS)),
});
