import { cleanSettings } from "@/lib/databases/clean-settings";
import type { Rules } from "@/lib/databases/field-def";
import type { FieldType } from "@/lib/databases/field-types";

/** The rules of an optional field of this type, with its settings completed. */
export function fieldRules(type: FieldType, settings: Record<string, unknown> = {}): Rules {
  const cleaned = cleanSettings(type, settings);
  if (!cleaned.ok) throw new Error(cleaned.message);
  return { type, settings: cleaned.settings, required: false };
}
