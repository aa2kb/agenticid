import { optionalText } from "./optional-text";
import type { FrontMatter } from "./read-front-matter";

const MISSING: ReadonlySet<unknown> = new Set([undefined, null, ""]);

/** A text setting every post needs. Throws an error naming the file and the setting when it is missing. */
export function requiredText(front: FrontMatter, key: string): string {
  if (MISSING.has(front.data[key])) {
    throw new Error(`${front.file}: front matter "${key}" is missing`);
  }
  return optionalText(front, key);
}
