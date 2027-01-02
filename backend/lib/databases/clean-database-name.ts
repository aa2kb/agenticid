import { ApiProblemError } from "../api/problem";
import { cleanName } from "../drive/clean-name";

export const DATABASE_NAME_MAX = 80;

/** A database name as it is stored: trimmed and within the limit, or a 400 that says what is wrong. */
export function cleanDatabaseName(name: string): string {
  const cleaned = cleanName(name, DATABASE_NAME_MAX);
  if (!cleaned.ok) throw new ApiProblemError(400, "invalid_input", cleaned.message);
  return cleaned.name;
}
