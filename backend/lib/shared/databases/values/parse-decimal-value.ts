import type { Rules } from "../field-def";
import { fieldProblem } from "../field-problem";
import { DECIMAL } from "../limits";
import { parseDecimal } from "../parse-decimal";
import { showDecimal } from "../show-decimal";
import type { ValueCheck } from "./value-check";

/** A decimal written as text, within the field's digits and its lowest and highest value. */
export function parseDecimalValue(value: unknown, { settings }: Rules): ValueCheck {
  if (typeof value !== "string") {
    return fieldProblem('must be a decimal written as text, like "12.50"');
  }
  const { max, min, precision = DECIMAL.precision, scale = DECIMAL.scale } = settings;
  const parsed = parseDecimal(value, precision, scale);
  if (!parsed.ok) return parsed;
  if (min !== undefined && parsed.stored < min) {
    return fieldProblem(`must be at least ${showDecimal(min, scale)}`);
  }
  if (max !== undefined && parsed.stored > max) {
    return fieldProblem(`must be at most ${showDecimal(max, scale)}`);
  }
  return parsed;
}
