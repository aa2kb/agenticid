import type { LiveText } from "./current";
import { digest } from "./digest";

/** Some kinds lack a modification timestamp. Validate the actual text even for semantic matches. */
export async function recordRevision(
  instance: string,
  key: string,
  doc: LiveText,
): Promise<string> {
  return digest(JSON.stringify([instance, key, doc.updated, doc.text]));
}
