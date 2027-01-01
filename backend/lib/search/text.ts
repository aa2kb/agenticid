/** Small text helpers for search: tokens, stems, excerpts. */

const STOP: ReadonlySet<string> = new Set([
  "the",
  "a",
  "an",
  "and",
  "or",
  "of",
  "to",
  "in",
  "on",
  "for",
  "is",
  "are",
  "we",
  "do",
  "how",
  "our",
  "my",
  "with",
  "at",
  "by",
  "it",
  "this",
  "that",
]);

/** A crude stem: enough that "invoices" finds "invoice" and "paying" finds "pay". */
export const stem = (word: string): string =>
  word.length > 4
    ? word.replace(/(ing|ed|es|s)$/, "")
    : word.length > 3
      ? word.replace(/s$/, "")
      : word;

export function tokens(text: string): string[] {
  return (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
    .filter((t) => t.length > 1 && !STOP.has(t))
    .map(stem);
}

/** Words that mean nearly the same thing, for the local matcher's "meaning" step (Cloudflare's own model does this in production). */
const SYNONYMS: string[][] = [
  ["pay", "payment", "invoice", "bill", "billing", "supplier", "vendor"],
  ["meet", "meeting", "call", "sync", "standup"],
  ["car", "vehicle", "auto"],
  ["buy", "purchase", "order"],
  ["fix", "bug", "defect", "issue"],
  ["email", "mail", "message"],
  ["doc", "document", "file", "report"],
];
const GROUP: ReadonlyMap<string, number> = new Map(
  SYNONYMS.flatMap((words, group) => words.map((word) => [stem(word), group] as const)),
);
export const meaning = (token: string): string =>
  GROUP.has(token) ? `~${GROUP.get(token)}` : token;

/** Removes the markers AI Search adds around a chunk of a D1 row (`# title` and `- **key:** value` lines). */
export function plain(text: string): string {
  return text
    .split("\n")
    .filter((line) => !/^\s*#\s/.test(line) && !/^\s*-\s+\*\*[^*]+:\*\*/.test(line))
    .join(" ")
    .replaceAll(/\s+/g, " ")
    .trim();
}

/** True when the query shares a word (or a near-synonym) with the text: the same lexical rule the local backend matches by. */
export function overlaps(query: string, text: string): boolean {
  const own = tokens(text);
  const exact = new Set(own);
  const near = new Set(own.map(meaning));
  return tokens(query).some((w) => exact.has(w) || near.has(meaning(w)));
}

export const SNIPPET_MAX = 200;

/** A short excerpt around the first query word, without line breaks, at most SNIPPET_MAX characters. */
export function excerpt(text: string, query: string): string {
  const flat = text.replaceAll(/\s+/g, " ").trim();
  if (flat.length <= SNIPPET_MAX) return flat;
  const lower = flat.toLowerCase();
  const at = query
    .toLowerCase()
    .split(/\s+/)
    .map((w) => (w.length > 1 ? lower.indexOf(w) : -1))
    .find((i) => i >= 0);
  const start = Math.max(0, (at ?? 0) - 60);
  const piece = flat.slice(start, start + SNIPPET_MAX);
  return `${start > 0 ? "…" : ""}${piece}${start + SNIPPET_MAX < flat.length ? "…" : ""}`;
}
