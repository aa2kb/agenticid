import { LIMITS } from "@/lib/databases/fields";

import { ApiProblemError } from "../api/problem";

/** Refuses a table with more fields than D1 has columns for. */
export function checkColumnLimit(fields: number): void {
  const { maxColumns, maxFields, reservedColumns } = LIMITS;
  if (fields <= maxFields) return;
  throw new ApiProblemError(
    409,
    "column_limit",
    `A table can have ${maxColumns} columns, ${reservedColumns} of them reserved for the system, so ${maxFields} fields. Archived fields still count`,
  );
}
