/** Platform and product limits. */
export const LIMITS = {
  /** D1 allows 100 columns per table. */
  maxColumns: 100,
  /** id, created_at, updated_at, created_by, updated_by, archived_at, version: counted against the limit. */
  reservedColumns: 7,
  /** The fields a table can hold (maxColumns minus the reserved ones; archived fields still count). */
  maxFields: 93,
  maxTables: 100,
  nameMax: 40,
  labelMax: 80,
  shortTextMax: 255,
  longTextMax: 100_000,
  optionsMax: 50,
  commentMax: 1000,
  pageDefault: 50,
  pageMax: 200,
  /** One D1 database holds up to 10 GB on Workers Paid. */
  capacityBytes: 10 * 1024 ** 3,
} as const;

/** The digits of a decimal in total (the most, and the default), and after the decimal point by default. */
export const DECIMAL = { precision: 18, scale: 2 } as const;
