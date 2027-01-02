import type { FieldDef } from "@/lib/databases/field-def";
import { parseFullName } from "@/lib/databases/parse-full-name";

import { invalidInput } from "./invalid-input";
import type { TableDef } from "./load-catalog";

/** Tells the caller which key to use instead. */
function explainKey(tableKey: string, fields: readonly FieldDef[], key: string): string {
  const parsed = parseFullName(key);
  const sameName = fields.find((field) => field.name === (parsed?.name ?? key));
  if (!parsed) {
    return sameName
      ? `${key}: use the full key ${sameName.key}. Row data is keyed by <name>__<type>`
      : `${key}: not a field of ${tableKey}. Keys look like contact_email__email`;
  }
  return sameName
    ? `${key}: the field ${parsed.name} is of type ${sameName.type}; its key is ${sameName.key}`
    : `${key}: ${tableKey} has no field "${parsed.name}"`;
}

/** The field a key names, or the error that tells the caller which key to use. */
export function resolveKey(table: TableDef, key: string): FieldDef {
  const active = table.fields.filter((field) => !field.archived);
  const field = active.find((known) => known.key === key);
  if (field) return field;
  throw invalidInput(explainKey(table.key, active, key), "invalid_field_key");
}
