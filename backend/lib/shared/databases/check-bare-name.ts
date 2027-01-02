import { fieldProblem } from "./field-problem";
import type { FieldProblem } from "./field-problem";
import { LIMITS } from "./limits";

const BARE = /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/;

/** A bare field name or table key: lower case letters, digits and single underscores; starts with a letter. */
export function checkBareName(
  raw: unknown,
  what = "name",
): { ok: true; name: string } | FieldProblem {
  if (typeof raw !== "string" || !raw) return fieldProblem(`Give the ${what}`);
  if (raw.includes("__")) {
    const column = what === "name" ? "<name>__<type>" : "that name";
    return fieldProblem(
      `The ${what} "${raw}" contains "__", which is reserved. Give the bare ${what} and the type separately; the column becomes ${column}`,
    );
  }
  if (raw.length > LIMITS.nameMax) {
    return fieldProblem(`The ${what} can have up to ${LIMITS.nameMax} characters`);
  }
  if (!BARE.test(raw)) {
    return fieldProblem(
      `The ${what} "${raw}" must use lower case letters, digits and single underscores, and start with a letter`,
    );
  }
  return { ok: true, name: raw };
}
