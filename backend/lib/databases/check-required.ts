import { invalidInput } from "./invalid-input";
import type { TableDef } from "./load-catalog";
import type { FieldValue } from "./read-values";

/** Refuses a new row that leaves out a required field without a default. */
export function checkRequired(table: TableDef, values: readonly FieldValue[]): void {
  const sent = new Set(values.map(({ field }) => field.key));
  const missing = table.fields.find(
    (field) => !field.archived && field.required && field.default === null && !sent.has(field.key),
  );
  if (missing) throw invalidInput(`${missing.key}: is required`, "invalid_value");
}
