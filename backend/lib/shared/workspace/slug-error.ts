import { SLUG_PATTERN } from "./limits";
import { reservedSlug } from "./reserved-slug";

/** Why an address cannot be used, or null. "Taken" is only known to the server. */
export function slugError(slug: string): string | null {
  const value = slug.trim().toLowerCase();
  if (!SLUG_PATTERN.test(value)) return "Address: 3 to 32 letters, numbers or hyphens";
  return reservedSlug(value) ? "That address is reserved" : null;
}
