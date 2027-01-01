const SNIPPET_MAX = 200;
/** How many characters an excerpt shows before the first query word. */
const LEAD = 60;

/** A short excerpt around the first query word, without line breaks, at most SNIPPET_MAX characters. */
export function excerpt(text: string, query: string): string {
  const flat = text.replaceAll(/\s+/g, " ").trim();
  if (flat.length <= SNIPPET_MAX) return flat;
  const lower = flat.toLowerCase();
  const at = query
    .toLowerCase()
    .split(/\s+/)
    .map((word) => (word.length > 1 ? lower.indexOf(word) : -1))
    .find((found) => found >= 0);
  const start = Math.max(0, (at ?? 0) - LEAD);
  const piece = flat.slice(start, start + SNIPPET_MAX);
  return `${start > 0 ? "…" : ""}${piece}${start + SNIPPET_MAX < flat.length ? "…" : ""}`;
}
