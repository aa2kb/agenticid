import type { Shown } from "@/lib/databases/field-def";
import { showValue } from "@/lib/databases/show-value";

import type { FieldValue } from "./read-values";
import type { Row } from "./store";

type ValueChange = { key: string; from: Shown; to: Shown };

/** What changed, for the timeline: each value as it was shown before and as it is now. A new row has nothing before. */
export const valueChanges = (values: readonly FieldValue[], before?: Row): ValueChange[] =>
  values.map(({ field, shown }) => ({
    key: field.key,
    from: before ? showValue(field, before[field.key]) : null,
    to: shown,
  }));
