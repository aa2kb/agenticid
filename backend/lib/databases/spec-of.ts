import type { FieldDef } from "@/lib/databases/field-def";
import { parseValue } from "@/lib/databases/parse-value";

import type { ColumnSpec } from "./column-sql";

/** A field as the column that stores it, with its default in the stored form. */
export function specOf(field: FieldDef): ColumnSpec {
  const { archived, key, required, settings, type } = field;
  const parsed = parseValue({ type, settings, required: false }, field.default);
  return {
    key,
    type,
    required,
    settings,
    archived,
    storedDefault: parsed.ok ? parsed.stored : null,
  };
}
