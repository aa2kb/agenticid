import { fieldProblem } from "../field-problem";
import { readWholeNumber } from "./read-whole-number";
import type { RawSettings, SettingsCheck } from "./settings-check";

const SAFE = { low: Number.MIN_SAFE_INTEGER, high: Number.MAX_SAFE_INTEGER } as const;

/** Integer fields: an optional lowest and highest value. */
export function cleanInteger(input: RawSettings): SettingsCheck {
  const low = readWholeNumber(input, { key: "min", ...SAFE });
  if (!low.ok) return low;
  const high = readWholeNumber(input, { key: "max", ...SAFE });
  if (!high.ok) return high;
  const [min, max] = [low.value, high.value];
  if (min !== undefined && max !== undefined && min > max) {
    return fieldProblem("min cannot be above max");
  }
  const settings = { ...(min === undefined ? {} : { min }), ...(max === undefined ? {} : { max }) };
  return { ok: true, settings };
}
