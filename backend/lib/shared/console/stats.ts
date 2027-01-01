/** Counting by UTC day for Home, the same for the database and the sample data. */
export const DAY_MS = 86_400_000;
export const WEEK_DAYS = 7;
export const CHART_DAYS = 2 * WEEK_DAYS;
/** Agents listed under "Busiest agents". */
export const BUSIEST_LIMIT = 5;

/** The UTC day a time falls on, counted from 1970. */
export const dayOf = (ms: number): number => Math.floor(ms / DAY_MS);

/** One count per day for the `CHART_DAYS` days ending `today`, oldest first; a day with nothing is 0. */
export function dailySeries(rows: { day: number; count: number }[], today: number): number[] {
  const counts = new Map(rows.map((r) => [r.day, r.count]));
  return Array.from({ length: CHART_DAYS }, (_, i) => counts.get(today - CHART_DAYS + 1 + i) ?? 0);
}

const total = (days: number[]): number => days.reduce((sum, n) => sum + n, 0);

export const weekTotals = (days: number[]): { week: number; previous: number } => ({
  week: total(days.slice(-WEEK_DAYS)),
  previous: total(days.slice(0, -WEEK_DAYS)),
});

/** What the chart shows, in words: the chart itself is hidden from screen readers. */
export function weekSummary(days: number[]): string {
  const { week, previous } = weekTotals(days);
  const change = week - previous;
  const compared =
    change === 0
      ? "same as last week"
      : `${Math.abs(change)} ${change > 0 ? "more" : "fewer"} than last week`;
  return `${week} this week, ${compared}`;
}
