import type { FieldDef, Shown } from "@/lib/databases/field-def";
import { parseValue } from "@/lib/databases/parse-value";
import { showValue } from "@/lib/databases/show-value";

import { convertValue } from "./convert-value";
import type { Impact } from "./field-change";
import { fieldDifference } from "./field-difference";
import type { Cell } from "./store";

export type StoredValue = { id: string; value: Cell };
export type Measured = {
  impact: Impact;
  /** The stored value each row gets; null empties a value that does not fit. */
  updates: { id: string; stored: Cell }[];
  /** Every value keeps its stored form, so the whole column can be copied at once. */
  bulkCopy: boolean;
};
/** What happens to one value: the stored form it gets, and why it does not fit when it does not. */
type Outcome = { stored?: Cell; refused?: { value: Shown; message: string } };

const MAX_SAMPLES = 5;

type Judge = (stored: Cell) => Outcome;

function createJudge(old: FieldDef, next: FieldDef): Judge {
  const { scale: scaleChanged } = fieldDifference(old, next);
  const needsValue = next.required && next.default === null;
  return (stored) => {
    const value = showValue(old, stored);
    if (value === null) {
      const message = "has no value and the field is now required";
      return needsValue ? { refused: { value, message } } : {};
    }
    if (scaleChanged) {
      const message = "has a value; the number of decimal places cannot change while values exist";
      return { stored: null, refused: { value, message } };
    }
    const parsed = parseValue(next, convertValue(old.type, next.type, value));
    return parsed.ok
      ? { stored: parsed.stored }
      : { stored: null, refused: { value, message: parsed.message } };
  };
}

/** Checks the value of every row against the new definition of its field. */
export function measureImpact(
  old: FieldDef,
  next: FieldDef,
  values: readonly StoredValue[],
): Measured {
  const judge = createJudge(old, next);
  const outcomes = values.map(({ id, value }) => ({ id, before: value, ...judge(value) }));
  const refused = outcomes.flatMap((outcome) =>
    outcome.refused ? [{ id: outcome.id, ...outcome.refused }] : [],
  );
  const updates = outcomes.flatMap(({ id, stored }) =>
    stored === undefined ? [] : [{ id, stored }],
  );
  const bulkCopy = outcomes.every(
    ({ before, stored }) => stored === undefined || (stored !== null && stored === before),
  );
  const rewrites = next.type === old.type || bulkCopy ? 0 : updates.length;
  const samples = refused.slice(0, MAX_SAMPLES);
  const impact = { rows: values.length, invalid: refused.length, rewrites, samples };
  return { impact, updates, bulkCopy };
}
