import { meaning } from "./meaning";
import { tokens } from "./tokens";

/** The words of a text, and the meanings they stand for. */
export type WordSets = { exact: Set<string>; near: Set<string> };

/** Works out the words of a text once, so each search only looks them up. */
export function wordSets(text: string): WordSets {
  const words = tokens(text);
  return { exact: new Set(words), near: new Set(words.map((word) => meaning(word))) };
}
