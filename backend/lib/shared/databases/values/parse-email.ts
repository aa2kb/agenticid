import { fieldProblem } from "../field-problem";
import type { ValueCheck } from "./value-check";

const EMAIL = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/;
const MAX_LENGTH = 254;

/** An email address, in lower case. */
export function parseEmail(value: unknown): ValueCheck {
  if (typeof value !== "string") return fieldProblem("must be an email address");
  const email = value.trim().toLowerCase();
  if (email.length > MAX_LENGTH || !EMAIL.test(email)) {
    return fieldProblem("must be an email address like name@example.com");
  }
  return { ok: true, stored: email };
}
