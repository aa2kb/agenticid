import { meaning } from "./meaning";
import { tokens } from "./tokens";

/** True when the query shares a word (or a near-synonym) with the text: the same lexical rule the local backend matches by. */
export function overlaps(query: string, text: string): boolean {
  const own = tokens(text);
  const exact = new Set(own);
  const near = new Set(own.map((word) => meaning(word)));
  return tokens(query).some((word) => exact.has(word) || near.has(meaning(word)));
}
