import type { auditLog } from "@schema";

export type AuditRow = typeof auditLog.$inferSelect;

/** The different ids that `pick` finds in these rows. */
export function distinctIds(rows: AuditRow[], pick: (row: AuditRow) => string | null): string[] {
  const ids = rows.map((row) => pick(row));
  return [...new Set(ids.filter((id): id is string => Boolean(id)))];
}
