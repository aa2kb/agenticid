import type { DatabaseField } from "@/lib/api/operations";

/** The header above fields in a table. */
export const FIELD_HEADER = ["KEY", "TYPE", "LABEL", "REQUIRED", "DEFAULT", "UPDATED-AT", ""];

/** Draws a field as a row. Its updated-at is the number that `fields update` takes, so it can be copied. */
export function drawField(field: DatabaseField): string[] {
  return [
    field.key,
    field.type,
    field.label,
    field.required ? "yes" : "",
    String(field.default ?? ""),
    String(field.updatedAt),
    field.archived ? "archived" : "",
  ];
}
