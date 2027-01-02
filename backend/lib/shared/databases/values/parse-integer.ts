import type { Rules } from "../field-def";
import { fieldProblem } from "../field-problem";
import type { ValueCheck } from "./value-check";

/** A whole number within the field's lowest and highest value. */
export function parseInteger(value: unknown, { settings: { max, min } }: Rules): ValueCheck {
  if (typeof value !== "number" || !Number.isSafeInteger(value)) {
    return fieldProblem("must be a whole number");
  }
  if (min !== undefined && value < min) return fieldProblem(`must be at least ${min}`);
  if (max !== undefined && value > max) return fieldProblem(`must be at most ${max}`);
  return { ok: true, stored: value };
}
