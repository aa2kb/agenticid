import { LIMITS } from "@/lib/databases/limits";

import { invalidInput } from "./invalid-input";

/** A comment's text as it is stored: trimmed, not empty and within the limit. */
export function cleanComment(body: string): string {
  const text = body.trim();
  if (!text) throw invalidInput("body: a comment cannot be empty", "invalid_value");
  if (text.length <= LIMITS.commentMax) return text;
  throw invalidInput(`body: at most ${LIMITS.commentMax} characters`, "invalid_value");
}
