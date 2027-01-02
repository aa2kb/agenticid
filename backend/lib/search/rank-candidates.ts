import { refString } from "@/lib/items/ref-string";

import type { Candidate } from "./candidate";
import { MAX_WINDOW } from "./types";

const isBetter = (next: Candidate, have: Candidate): boolean =>
  next.score > have.score || (next.pages !== undefined && !have.pages && next.score === have.score);

/** One list, best first, with each item once. */
export function rankCandidates(passages: Candidate[], names: Candidate[]): Candidate[] {
  const best = new Map<string, Candidate>();
  for (const next of passages) {
    const key = refString(next.ref);
    const have = best.get(key);
    if (!have || isBetter(next, have)) best.set(key, next);
  }
  for (const named of names) {
    const key = refString(named.ref);
    const have = best.get(key);
    // A name that holds every word ranks first; a chunk of the file's content, when there is one, stays the excerpt.
    best.set(key, have ? { ...have, score: named.score } : named);
  }
  return [...best]
    .toSorted(([keyA, one], [keyB, other]) => other.score - one.score || keyA.localeCompare(keyB))
    .slice(0, MAX_WINDOW)
    .map(([, candidate]) => candidate);
}
