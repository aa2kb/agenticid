import { isRecord } from "../is-record";
import { fieldProblem } from "./field-problem";
import { TYPE_LABELS } from "./field-types";
import type { FieldType } from "./field-types";
import { LIMITS } from "./limits";
import { cleanDecimal } from "./settings/clean-decimal";
import { cleanInteger } from "./settings/clean-integer";
import { cleanRelation } from "./settings/clean-relation";
import { cleanSelect } from "./settings/clean-select";
import { cleanText } from "./settings/clean-text";
import type { RawSettings, SettingsCheck } from "./settings/settings-check";

/** The settings a type has, and how they are validated and completed. */
type TypeSettings = { keys: readonly string[]; clean: (input: RawSettings) => SettingsCheck };

const NONE: TypeSettings = { keys: [], clean: () => ({ ok: true, settings: {} }) };

const SETTINGS: Readonly<Record<FieldType, TypeSettings>> = {
  short_text: { keys: ["maxLength"], clean: (input) => cleanText(input, LIMITS.shortTextMax) },
  long_text: { keys: ["maxLength"], clean: (input) => cleanText(input, LIMITS.longTextMax) },
  integer: { keys: ["min", "max"], clean: cleanInteger },
  decimal: { keys: ["precision", "scale", "min", "max"], clean: cleanDecimal },
  email: NONE,
  phone: NONE,
  url: NONE,
  date: NONE,
  timestamp: NONE,
  checkbox: NONE,
  single_select: { keys: ["options"], clean: cleanSelect },
  person: NONE,
  relation: { keys: ["table"], clean: cleanRelation },
};

/** Validates and completes the settings of a type; rejects settings the type does not have. */
export function cleanSettings(type: FieldType, raw: unknown): SettingsCheck {
  const input = raw ?? {};
  if (!isRecord(input)) return fieldProblem("settings must be an object");
  const { clean, keys } = SETTINGS[type];
  const unknown = Object.keys(input).find((key) => !keys.includes(key));
  if (unknown !== undefined) {
    return fieldProblem(`${unknown} is not a setting of ${TYPE_LABELS[type]} fields`);
  }
  return clean(input);
}
