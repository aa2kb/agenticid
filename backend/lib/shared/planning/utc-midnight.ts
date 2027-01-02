const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Midnight UTC of a day written YYYY-MM-DD, or null for another form. 2026-02-31 rolls over to March. */
export function utcMidnight(day: string): Date | null {
  const match = DAY.exec(day);
  if (!match) return null;
  const [year = 0, month = 0, date = 0] = match.slice(1).map(Number);
  return new Date(Date.UTC(year, month - 1, date));
}
