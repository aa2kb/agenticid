import { readWholeNumber } from "./read-whole-number";
import type { RawSettings, SettingsCheck } from "./settings-check";

/** Text fields: the most characters a value can have, up to the limit of the type, which is also the default. */
export function cleanText(input: RawSettings, limit: number): SettingsCheck {
  const maxLength = readWholeNumber(input, { key: "maxLength", low: 1, high: limit });
  if (!maxLength.ok) return maxLength;
  return { ok: true, settings: { maxLength: maxLength.value ?? limit } };
}
