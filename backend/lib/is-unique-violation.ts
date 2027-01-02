/** What PostgreSQL answers when a row would repeat a value that must be unique. */
const UNIQUE_VIOLATION = "23505";

/** Whether the database refused a row because another one took its unique value first. */
export function isUniqueViolation(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const { cause } = error;
  return ("code" in error && error.code === UNIQUE_VIOLATION) || isUniqueViolation(cause);
}
