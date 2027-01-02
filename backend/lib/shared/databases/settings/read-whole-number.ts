import { fieldProblem } from "../field-problem";
import type { FieldProblem } from "../field-problem";
import type { RawSettings } from "./settings-check";

type Range = { key: string; low: number; high: number };

/** A setting that is a whole number in a range, or undefined when it is not given. */
export function readWholeNumber(
  input: RawSettings,
  { high, key, low }: Range,
): { ok: true; value: number | undefined } | FieldProblem {
  const value = input[key];
  if (value === undefined || value === null) return { ok: true, value: undefined };
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < low || value > high) {
    return fieldProblem(`${key} must be a whole number from ${low} to ${high}`);
  }
  return { ok: true, value };
}
