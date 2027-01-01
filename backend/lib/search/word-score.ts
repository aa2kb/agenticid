import { meaning } from "./meaning";
import type { WordSets } from "./word-sets";

/** What a word with a near-synonym in the text counts for. */
const NEAR = 0.5;

/** How well a text matches the words, from 0 (none) to 1 (every word itself). */
export function wordScore({ exact, near }: WordSets, words: string[]): number {
  let score = 0;
  for (const word of words) {
    if (exact.has(word)) score += 1;
    else if (near.has(meaning(word))) score += NEAR;
  }
  return score / words.length;
}
