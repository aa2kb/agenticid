import { fieldProblem } from "../field-problem";
import type { ValueCheck } from "./value-check";

const MIN_DIGITS = 8;
const MAX_DIGITS = 15;

/** An international phone number, without the spaces and signs between its digits. */
export function parsePhone(value: unknown): ValueCheck {
  if (typeof value !== "string") {
    return fieldProblem("must be an international phone number like +14155550123");
  }
  const text = value.trim();
  if (!/^\+[\d\s().-]+$/.test(text)) {
    return fieldProblem("must be an international phone number starting with +, like +14155550123");
  }
  const digits = text.slice(1).replaceAll(/\D/g, "");
  if (digits.length < MIN_DIGITS || digits.length > MAX_DIGITS || digits.startsWith("0")) {
    return fieldProblem("must be an international phone number with 8 to 15 digits");
  }
  return { ok: true, stored: `+${digits}` };
}
