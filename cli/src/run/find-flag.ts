import { usageError } from "../flags/usage-error";
import type { Flag } from "../types";

/** A flag as it was typed: which one, the value behind its `=`, and whether it was written as `--no-…`. */
export type TypedFlag = { flag: Flag; inline: string | undefined; isNegated: boolean };

const NEGATION = "no-";

function findNegated(name: string, flags: readonly Flag[]): Flag | undefined {
  if (!name.startsWith(NEGATION)) return undefined;
  const plain = name.slice(NEGATION.length);
  return flags.find((flag) => flag.name === plain && flag.type === "boolean");
}

function findLongFlag(word: string, flags: readonly Flag[]): TypedFlag {
  const [name = "", ...rest] = word.slice(2).split("=");
  const inline = rest.length > 0 ? rest.join("=") : undefined;
  const plain = flags.find((flag) => flag.name === name);
  const flag = plain ?? findNegated(name, flags);
  if (!flag) throw usageError(`Unknown flag --${name}`);
  return { flag, inline, isNegated: !plain };
}

/**
 * Finds the flag a word stands for: `--flag`, `--flag=value`, `--no-flag` or `-h`. Any other word is a value and gives
 * undefined. A short flag is one letter, so a longer word with one dash is a value: an RSVP token can start with `-` (it
 * is random, URL-safe text).
 */
export function findFlag(word: string, flags: readonly Flag[]): TypedFlag | undefined {
  if (word.startsWith("--")) return findLongFlag(word, flags);
  if (!/^-\D$/u.test(word)) return undefined;
  const flag = flags.find(({ short }) => short === word.slice(1));
  if (!flag) throw usageError(`Unknown flag ${word}`);
  return { flag, inline: undefined, isNegated: false };
}
