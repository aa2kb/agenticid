import { fieldProblem } from "../field-problem";
import type { ValueCheck } from "./value-check";

const ISO_TIME =
  /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:?\d{2})$/i;

/** A date and time with a time zone, as milliseconds since 1970. */
export function parseTimestamp(value: unknown): ValueCheck {
  if (typeof value !== "string" || !ISO_TIME.test(value.trim())) {
    return fieldProblem("must be a date and time with a time zone, like 2026-12-31T09:30:00Z");
  }
  const time = Date.parse(value.trim().replace(" ", "T"));
  if (Number.isNaN(time)) return fieldProblem("is not a real date and time");
  return { ok: true, stored: time };
}
