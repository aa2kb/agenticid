import type { FieldDef, Shown } from "@/lib/databases/field-def";
import { parseValue } from "@/lib/databases/parse-value";
import { showValue } from "@/lib/databases/show-value";

import { invalidInput } from "./invalid-input";

/** A field's default, validated against its type and settings and normalised as the API shows it. */
export function cleanDefault(
  { key, settings, type }: Pick<FieldDef, "key" | "settings" | "type">,
  value: Shown | undefined,
): Shown {
  if (value === undefined || value === null) return null;
  if (type === "person" || type === "relation") {
    throw invalidInput(`${key}: ${type} fields cannot have a default`, "invalid_field");
  }
  const parsed = parseValue({ type, settings, required: false }, value);
  if (!parsed.ok) throw invalidInput(`${key}: default ${parsed.message}`, "invalid_field");
  return showValue({ type, settings }, parsed.stored);
}
