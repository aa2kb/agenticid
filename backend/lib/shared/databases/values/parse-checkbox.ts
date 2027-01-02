import { fieldProblem } from "../field-problem";
import type { ValueCheck } from "./value-check";

/** True or false, as 1 or 0. */
export function parseCheckbox(value: unknown): ValueCheck {
  if (typeof value !== "boolean") return fieldProblem("must be true or false");
  return { ok: true, stored: value ? 1 : 0 };
}
