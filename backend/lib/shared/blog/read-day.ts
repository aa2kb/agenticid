import type { FrontMatter } from "./read-front-matter";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_LENGTH = 10;

/** A date setting as `YYYY-MM-DD`; `readText` says whether the setting is required. Throws when it is no date. */
export function readDay(
  front: FrontMatter,
  key: string,
  readText: (front: FrontMatter, key: string) => string,
): string {
  const raw = front.data[key];
  const day = raw instanceof Date ? raw.toISOString().slice(0, DAY_LENGTH) : readText(front, key);
  if (day && (!DAY.test(day) || Number.isNaN(Date.parse(day)))) {
    throw new Error(`${front.file}: front matter "${key}" must be a date like 2026-12-15`);
  }
  return day;
}
