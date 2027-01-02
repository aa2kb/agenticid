import type { FieldDef, Settings, Shown } from "@/lib/databases/field-def";
import type { FieldType } from "@/lib/databases/field-types";
import { showDecimal } from "@/lib/databases/show-decimal";

export type ApiField = {
  id: string;
  name: string;
  type: FieldType;
  key: string;
  label: string;
  required: boolean;
  default: Shown;
  settings: Record<string, unknown>;
  position: number;
  archived: boolean;
  updatedAt: number;
};

const DEFAULT_SCALE = 2;

/** A decimal's limits are stored as whole numbers and shown as decimals. */
function presentDecimalSettings(settings: Settings): Record<string, unknown> {
  const { max, min, scale = DEFAULT_SCALE } = settings;
  return {
    ...settings,
    ...(min === undefined ? {} : { min: showDecimal(min, scale) }),
    ...(max === undefined ? {} : { max: showDecimal(max, scale) }),
  };
}

/** A field as the API shows it: a decimal's min and max are written as decimals. */
export function presentField(field: FieldDef): ApiField {
  const { settings, type } = field;
  return {
    id: field.id,
    name: field.name,
    type,
    key: field.key,
    label: field.label,
    required: field.required,
    default: field.default,
    settings: type === "decimal" ? presentDecimalSettings(settings) : { ...settings },
    position: field.position,
    archived: field.archived,
    updatedAt: field.updatedAt ?? 0,
  };
}
