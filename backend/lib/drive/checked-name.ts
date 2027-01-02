import { ApiProblemError } from "../api/problem";
import { cleanName } from "./clean-name";

/** A file, folder or drive name ready to store, with its key for uniqueness; refuses what is not allowed with a 400. */
export function checkedName(raw: string, max?: number): { name: string; key: string } {
  const cleaned = cleanName(raw, max);
  if (!cleaned.ok) throw new ApiProblemError(400, "invalid_input", cleaned.message);
  return { name: cleaned.name, key: cleaned.key };
}
