import type { FieldDef } from "@/lib/databases/field-def";

export type FieldDifference = {
  type: boolean;
  /** The type, the settings or whether a value is required: the rows that exist must be checked. */
  constraints: boolean;
  /** The decimal places of a field that stays a decimal. */
  scale: boolean;
  key: boolean;
  default: boolean;
};

const differs = (one: unknown, other: unknown): boolean =>
  JSON.stringify(one) !== JSON.stringify(other);

/** What changes between two definitions of one field. */
export function fieldDifference(old: FieldDef, next: FieldDef): FieldDifference {
  const type = next.type !== old.type;
  return {
    type,
    constraints: type || next.required !== old.required || differs(next.settings, old.settings),
    scale: !type && next.type === "decimal" && next.settings.scale !== old.settings.scale,
    key: next.key !== old.key,
    default: differs(next.default, old.default),
  };
}
