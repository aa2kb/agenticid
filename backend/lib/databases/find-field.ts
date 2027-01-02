import type { FieldDef } from "@/lib/databases/field-def";

import { ApiProblemError } from "../api/problem";
import type { TableDef } from "./load-catalog";

/** A field of the table by its full key, archived or not; a 404 that explains the key otherwise. */
export function findField(table: TableDef, key: string): FieldDef {
  const field = table.fields.find((known) => known.key === key);
  if (field) return field;
  throw new ApiProblemError(
    404,
    "not_found",
    `${table.key} has no field "${key}". Use the full field key, like contact_email__email`,
  );
}
