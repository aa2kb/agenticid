import { fieldProblem } from "../field-problem";
import { DECIMAL } from "../limits";
import { cleanBound } from "./clean-bound";
import { readWholeNumber } from "./read-whole-number";
import type { RawSettings, SettingsCheck } from "./settings-check";

function addBounds(
  input: RawSettings,
  digits: { precision: number; scale: number },
): SettingsCheck {
  const low = cleanBound("min", input.min, digits);
  if (!low.ok) return low;
  const high = cleanBound("max", input.max, digits);
  if (!high.ok) return high;
  const [min, max] = [low.value, high.value];
  if (min !== undefined && max !== undefined && min > max) {
    return fieldProblem("min cannot be above max");
  }
  const bounds = { ...(min === undefined ? {} : { min }), ...(max === undefined ? {} : { max }) };
  return { ok: true, settings: { ...digits, ...bounds } };
}

/** Decimal fields: the digits in total and after the point, and an optional lowest and highest value. */
export function cleanDecimal(input: RawSettings): SettingsCheck {
  const total = readWholeNumber(input, { key: "precision", low: 1, high: DECIMAL.precision });
  if (!total.ok) return total;
  const places = readWholeNumber(input, { key: "scale", low: 0, high: DECIMAL.precision });
  if (!places.ok) return places;
  const precision = total.value ?? DECIMAL.precision;
  const scale = places.value ?? Math.min(DECIMAL.scale, precision);
  if (scale > precision) return fieldProblem("scale cannot be above precision");
  return addBounds(input, { precision, scale });
}
