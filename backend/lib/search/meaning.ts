import { stem } from "./stem";

/** Words that mean nearly the same thing, for the local matcher's "meaning" step (Cloudflare's own model does this in production). */
const SYNONYMS: readonly (readonly string[])[] = [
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

/** What a token stands for: the same mark for every word of one group of near-synonyms, else the token itself. */
export function meaning(token: string): string {
  const group = GROUP.get(token);
  return group === undefined ? token : `~${group}`;
}
