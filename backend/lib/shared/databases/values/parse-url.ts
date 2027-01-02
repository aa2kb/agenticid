import { fieldProblem } from "../field-problem";
import type { ValueCheck } from "./value-check";

const MAX_LENGTH = 2000;

/** A web address in its normal form. */
export function parseUrl(value: unknown): ValueCheck {
  if (typeof value !== "string" || !URL.canParse(value.trim())) {
    return fieldProblem("must be a web address starting with http:// or https://");
  }
  const url = new URL(value.trim());
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return fieldProblem("must start with http:// or https://");
  }
  if (url.href.length > MAX_LENGTH) return fieldProblem("can have up to 2000 characters");
  return { ok: true, stored: url.href };
}
