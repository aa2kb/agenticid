import type { FieldDef } from "@/lib/databases/field-def";

import type { Statement } from "./store";

/** Adds a field to the catalog. Its column is created by a statement of its own. */
export const fieldInsert = (tableKey: string, field: FieldDef, at: number): Statement => ({
  sql: `INSERT INTO "_ag_fields" ("id", "table_key", "name", "type", "label", "required", "default_json", "settings_json", "position", "archived_at", "created_at", "updated_at") VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  params: [
    field.id,
    tableKey,
    field.name,
    field.type,
    field.label,
    field.required ? 1 : 0,
    field.default === null ? null : JSON.stringify(field.default),
    JSON.stringify(field.settings),
    field.position,
    field.archived ? at : null,
    at,
    at,
  ],
});
