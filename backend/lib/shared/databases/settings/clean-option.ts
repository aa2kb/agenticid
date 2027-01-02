import { isRecord } from "../../is-record";
import type { SelectOption } from "../field-def";
import { fieldProblem } from "../field-problem";
import type { FieldProblem } from "../field-problem";
import { LIMITS } from "../limits";
import { nameFromLabel } from "../name-from-label";

const OPTION_KEY = /^[a-z0-9][a-z0-9_-]{0,39}$/;

function readOption(raw: unknown): SelectOption {
  if (typeof raw === "string") {
    const key = nameFromLabel(raw).replaceAll("_", "-");
    return { key, label: raw.trim() || key };
  }
  const option = isRecord(raw) ? raw : {};
  const key = typeof option.key === "string" ? option.key : "";
  return { key, label: (typeof option.label === "string" && option.label.trim()) || key };
}

/** One option of a select field, given as its label alone or as a key with a label. */
export function cleanOption(raw: unknown): { ok: true; option: SelectOption } | FieldProblem {
  const option = readOption(raw);
  if (!OPTION_KEY.test(option.key)) {
    return fieldProblem(
      `Option key "${option.key}" must use lower case letters, digits, "-" and "_" (up to 40 characters)`,
    );
  }
  if (option.label.length > LIMITS.labelMax) {
    return fieldProblem(`Option labels can have up to ${LIMITS.labelMax} characters`);
  }
  return { ok: true, option };
}
