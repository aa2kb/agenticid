import type { Rules } from "./field-def";
import { fieldProblem } from "./field-problem";
import type { FieldType } from "./field-types";
import { parseCheckbox } from "./values/parse-checkbox";
import { parseDate } from "./values/parse-date";
import { parseDecimalValue } from "./values/parse-decimal-value";
import { parseEmail } from "./values/parse-email";
import { parseId } from "./values/parse-id";
import { parseInteger } from "./values/parse-integer";
import { parseOption } from "./values/parse-option";
import { parsePhone } from "./values/parse-phone";
import { parseText } from "./values/parse-text";
import { parseTimestamp } from "./values/parse-timestamp";
import { parseUrl } from "./values/parse-url";
import type { ValueCheck, ValueParser } from "./values/value-check";

const PARSERS: Readonly<Record<FieldType, ValueParser>> = {
  short_text: parseText,
  long_text: parseText,
  integer: parseInteger,
  decimal: parseDecimalValue,
  email: parseEmail,
  phone: parsePhone,
  url: parseUrl,
  date: parseDate,
  timestamp: parseTimestamp,
  checkbox: parseCheckbox,
  single_select: parseOption,
  person: (value) => parseId(value, "must be the id of an agent (ag_…)"),
  relation: (value, { settings }) => parseId(value, `must be the id of a row in ${settings.table}`),
};

/** Validates one value against a field's rules. `null` means empty. `undefined` is handled by the caller. */
export function parseValue(rules: Rules, value: unknown): ValueCheck {
  if (value === null) {
    return rules.required ? fieldProblem("is required") : { ok: true, stored: null };
  }
  return PARSERS[rules.type](value, rules);
}
