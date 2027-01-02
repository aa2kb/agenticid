import { fieldProblem } from "../field-problem";
import type { ValueCheck } from "./value-check";

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** A calendar date that exists, as YYYY-MM-DD. */
export function parseDate(value: unknown): ValueCheck {
  const match = typeof value === "string" ? ISO_DATE.exec(value) : null;
  if (!match) return fieldProblem("must be a date like 2026-12-31");
  const [date, ...parts] = match;
  const [year = 0, month = 0, day = 0] = parts.map(Number);
  const real = new Date(Date.UTC(year, month - 1, day));
  const exists =
    real.getUTCFullYear() === year && real.getUTCMonth() === month - 1 && real.getUTCDate() === day;
  return exists ? { ok: true, stored: date } : fieldProblem("is not a real date");
}
