import { stem } from "./stem";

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

/** The words of a text that a search compares: lower case, without filler words, as stems. */
export function tokens(text: string): string[] {
  return (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
    .filter((word) => word.length > 1 && !STOP.has(word))
    .map((word) => stem(word));
}
