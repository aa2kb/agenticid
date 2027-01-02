import { BRANDS, RESERVED_SLUGS } from "./reserved-words";

/** The letter that each digit can stand for. */
const LETTERS: Readonly<Record<string, string>> = {
  "0": "o",
  "1": "i",
  "3": "e",
  "4": "a",
  "5": "s",
  "7": "t",
  "8": "b",
  "9": "g",
};

/** A word without hyphens, with one form for the characters that look alike. */
const simplify = (word: string): string =>
  word
    .replaceAll("-", "")
    .replaceAll(/\d/g, (digit) => LETTERS[digit] ?? digit)
    .replaceAll("l", "i");

const SIMPLE_BRANDS: readonly string[] = BRANDS.map((brand) => simplify(brand));

/** True for an address that self-service never gives out: reserved, or one that looks like a known brand. */
export function reservedSlug(value: string): boolean {
  const word = value.toLowerCase();
  const simple = simplify(word);
  return (
    word.startsWith("xn--") ||
    /^v\d+(?:-\d+)*$/.test(word) ||
    [word, word.replace(/-?[0-9]+$/, ""), word.replaceAll("-", "")].some((form) =>
      RESERVED_SLUGS.has(form),
    ) ||
    SIMPLE_BRANDS.some((brand) => simple.includes(brand))
  );
}
