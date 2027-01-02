import { CHART_DAYS } from "./stats";

/** One count per day for the `CHART_DAYS` days ending `today`, oldest first; a day with nothing is 0. */
export function dailySeries(rows: { day: number; count: number }[], today: number): number[] {
  const counts = new Map(rows.map((row) => [row.day, row.count]));
  const first = today - CHART_DAYS + 1;
  return Array.from({ length: CHART_DAYS }, (_, index) => counts.get(first + index) ?? 0);
}
