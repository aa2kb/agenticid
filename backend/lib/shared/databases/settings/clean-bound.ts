import { fieldProblem } from "../field-problem";
import type { FieldProblem } from "../field-problem";
import { parseDecimal } from "../parse-decimal";

type Digits = { precision: number; scale: number };

/** The lowest or highest value of a decimal field in its stored form, or undefined when it is not given. */
export function cleanBound(
  key: "min" | "max",
  value: unknown,
  { precision, scale }: Digits,
): { ok: true; value: number | undefined } | FieldProblem {
  if (value === undefined || value === null) return { ok: true, value: undefined };
  if (typeof value !== "string") {
    return fieldProblem(`${key} must be a decimal written as text, like "0.00"`);
  }
  const parsed = parseDecimal(value, precision, scale);
  return parsed.ok ? { ok: true, value: parsed.stored } : fieldProblem(`${key}: ${parsed.message}`);
}
