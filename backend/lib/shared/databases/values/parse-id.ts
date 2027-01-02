import { fieldProblem } from "../field-problem";
import type { ValueCheck } from "./value-check";

/** An id of something else: an agent or a row. The caller says which one in the refusal. */
export function parseId(value: unknown, refusal: string): ValueCheck {
  if (typeof value !== "string" || !value) return fieldProblem(refusal);
  return { ok: true, stored: value };
}
