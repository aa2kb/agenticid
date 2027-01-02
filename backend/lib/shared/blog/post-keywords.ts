import type { FrontMatter } from "./read-front-matter";

function listedWords(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String);
  return String(value)
    .split(",")
    .map((word) => word.trim());
}

/** The keywords of a post, from a list or from text with commas (`keywords` or `keyword`). */
export const postKeywords = ({ data }: FrontMatter): string[] =>
  listedWords(data.keywords ?? data.keyword ?? "").filter(Boolean);
