import type { Rules } from "../field-def";
import { fieldProblem } from "../field-problem";
import type { ValueCheck } from "./value-check";

/** Text within the field's length; short text is one line. */
export function parseText(value: unknown, { required, settings, type }: Rules): ValueCheck {
  if (typeof value !== "string") return fieldProblem("must be text");
  const text = value.normalize("NFC");
  if (required && !text.trim()) return fieldProblem("is required and cannot be blank");
  const maxLength = settings.maxLength ?? 0;
  if (text.length > maxLength) return fieldProblem(`can have up to ${maxLength} characters`);
  if (type === "short_text" && /[\r\n]/.test(text)) {
    return fieldProblem("must be one line; use a long text field for several lines");
  }
  return { ok: true, stored: text };
}
