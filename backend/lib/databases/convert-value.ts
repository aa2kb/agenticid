import type { Shown } from "@/lib/databases/field-def";
import type { FieldType } from "@/lib/databases/field-types";

type Present = Exclude<Shown, null>;
type Conversion = (shown: Present, oldType: FieldType) => unknown;

/** Whole numbers, also those written with empty decimals, such as "12.00". */
const WHOLE_NUMBER = /^(-?\d+)(?:\.0+)?$/;
const DATE_LENGTH = 10;

const toInteger: Conversion = (shown) => {
  if (typeof shown === "number") return shown;
  const whole = WHOLE_NUMBER.exec(String(shown))?.[1];
  return whole === undefined ? shown : Number(whole);
};

const toCheckbox: Conversion = (shown) => {
  if (shown === "true") return true;
  return shown === "false" ? false : shown;
};

/** The types that do not simply take a value as text. */
const CONVERSIONS: Readonly<Partial<Record<FieldType, Conversion>>> = {
  integer: toInteger,
  decimal: (shown) => (typeof shown === "boolean" ? shown : String(shown)),
  checkbox: toCheckbox,
  timestamp: (shown, oldType) => (oldType === "date" ? `${shown}T00:00:00Z` : shown),
  date: (shown, oldType) => (oldType === "timestamp" ? String(shown).slice(0, DATE_LENGTH) : shown),
};

/** What a value of the old type becomes under the new one: a value the new type accepts, or one it will refuse. */
export function convertValue(oldType: FieldType, newType: FieldType, shown: Shown): unknown {
  if (oldType === newType || shown === null) return shown;
  const convert = CONVERSIONS[newType];
  return convert ? convert(shown, oldType) : String(shown);
}
