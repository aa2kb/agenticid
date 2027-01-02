import { optionalText } from "./optional-text";
import type { FrontMatter } from "./read-front-matter";

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const slugFromFileName = (file: string): string =>
  file
    .replace(/^.*\//, "")
    .replace(/\.md$/, "")
    .replace(/^\d{4}-\d{2}-\d{2}-/, "");

/** The address of a post: its `slug` setting, or its file name without the date. Throws when it is not valid. */
export function postSlug(front: FrontMatter): string {
  const slug = optionalText(front, "slug") || slugFromFileName(front.file);
  if (!SLUG.test(slug)) {
    throw new Error(`${front.file}: the slug "${slug}" must be lower-case words joined by dashes`);
  }
  return slug;
}
