import { fieldProblem } from "./field-problem";
import type { FieldProblem } from "./field-problem";

const DECIMAL_TEXT = /^(-)?(\d+)(?:\.(\d+))?$/;

/** A decimal written as text, as the whole number that is stored: the value times 10^scale. */
export function parseDecimal(
  text: string,
  precision: number,
  scale: number,
): { ok: true; stored: number } | FieldProblem {
  const match = DECIMAL_TEXT.exec(text.trim());
  if (!match) return fieldProblem('must be a decimal written as text, like "12.50"');
  const [, minus, written = "", fraction = ""] = match;
  const whole = written.replace(/^0+(?=\d)/, "");
  if (fraction.length > scale) return fieldProblem(`has more than ${scale} decimal places`);
  if (whole.replace(/^0+$/, "").length > precision - scale) {
    return fieldProblem(`has more than ${precision - scale} digits before the decimal point`);
  }
  const size = Number(whole + fraction.padEnd(scale, "0"));
  if (!Number.isSafeInteger(size)) return fieldProblem("is too large");
  return { ok: true, stored: minus && size !== 0 ? -size : size };
}
