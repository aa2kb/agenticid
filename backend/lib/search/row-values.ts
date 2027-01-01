/** The driver answers a raw query's rows as objects, or as value lists in column order (the test database): this reads both. */
export const rowValues = (
  row: Record<string, unknown> | unknown[],
  columns: readonly string[],
): unknown[] => (Array.isArray(row) ? row : columns.map((column) => row[column]));
