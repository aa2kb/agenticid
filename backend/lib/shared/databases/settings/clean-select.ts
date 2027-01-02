import type { SelectOption } from "../field-def";
import { fieldProblem } from "../field-problem";
import { LIMITS } from "../limits";
import { cleanOption } from "./clean-option";
import type { RawSettings, SettingsCheck } from "./settings-check";

/** Select fields: the options to pick from, each with its own key. */
export function cleanSelect({ options: raw }: RawSettings): SettingsCheck {
  if (!Array.isArray(raw) || raw.length === 0) {
    return fieldProblem("options needs at least one option");
  }
  if (raw.length > LIMITS.optionsMax) {
    return fieldProblem(`A select can have up to ${LIMITS.optionsMax} options`);
  }
  const options: SelectOption[] = [];
  for (const item of raw) {
    const cleaned = cleanOption(item);
    if (!cleaned.ok) return cleaned;
    const { option } = cleaned;
    if (options.some(({ key }) => key === option.key)) {
      return fieldProblem(`Option key "${option.key}" is used twice`);
    }
    options.push(option);
  }
  return { ok: true, settings: { options } };
}
