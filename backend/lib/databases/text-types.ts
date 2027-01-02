import type { FieldType } from "@/lib/databases/field-types";

/** The field types that hold plain text, which searches and `contains` filters look into. */
export const TEXT_TYPES: ReadonlySet<FieldType> = new Set<FieldType>([
  "short_text",
  "long_text",
  "email",
  "phone",
  "url",
]);
