import type { FrontMatter } from "./read-front-matter";

/** A text setting of a post, trimmed, or an empty text when it is not set. Throws when it is not text. */
export function optionalText({ file, data }: FrontMatter, key: string): string {
  const value = data[key];
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") throw new TypeError(`${file}: front matter "${key}" must be text`);
  return value.trim();
}
