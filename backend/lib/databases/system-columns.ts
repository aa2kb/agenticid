/** The columns every table has, before the user's fields. */
export const SYSTEM_COLUMNS = [
  "id",
  "created_at",
  "updated_at",
  "created_by",
  "updated_by",
  "archived_at",
  "version",
] as const;
