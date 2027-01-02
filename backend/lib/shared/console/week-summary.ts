import { weekTotals } from "./week-totals";

/** What the chart shows, in words: the chart itself is hidden from screen readers. */
export function weekSummary(days: readonly number[]): string {
  const { previous, week } = weekTotals(days);
  const change = week - previous;
  if (change === 0) return `${week} this week, same as last week`;
  return `${week} this week, ${Math.abs(change)} ${change > 0 ? "more" : "fewer"} than last week`;
}
