import type { Rules } from "../field-def";
import { fieldProblem } from "../field-problem";
import type { ValueCheck } from "./value-check";

/** The key of one of the field's options. */
export function parseOption(value: unknown, { settings: { options = [] } }: Rules): ValueCheck {
  const chosen = options.find(({ key }) => key === value);
  if (chosen) return { ok: true, stored: chosen.key };
  return fieldProblem(`must be one of: ${options.map(({ key }) => key).join(", ")}`);
}
