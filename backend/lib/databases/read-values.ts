import type { FieldDef, Shown, Stored } from "@/lib/databases/field-def";
import { parseValue } from "@/lib/databases/parse-value";
import { showValue } from "@/lib/databases/show-value";

import { invalidInput } from "./invalid-input";
import type { TableDef } from "./load-catalog";
import { resolveKey } from "./resolve-key";

/** One value of a row: as it is stored and as the API shows it. */
export type FieldValue = { field: FieldDef; stored: Stored; shown: Shown };

/** Validates the values a request sends: field by field, with the full key in each message. */
export function readValues(table: TableDef, data: Record<string, unknown>): FieldValue[] {
  return Object.entries(data).flatMap(([key, sent]) => {
    const field = resolveKey(table, key);
    if (sent === undefined) return [];
    const parsed = parseValue(field, sent);
    if (!parsed.ok) throw invalidInput(`${key}: ${parsed.message}`, "invalid_value");
    return { field, stored: parsed.stored, shown: showValue(field, parsed.stored) };
  });
}
