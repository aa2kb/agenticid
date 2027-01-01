import { usageError } from "../flags/usage-error";
import type { Flag, Parsed } from "../types";
import { findFlag } from "./find-flag";
import type { TypedFlag } from "./find-flag";

type Value = Parsed["flags"][string];

function readBoolean({ flag, inline = "true", isNegated }: TypedFlag): boolean {
  if (inline !== "true" && inline !== "false") throw usageError(`--${flag.name} takes no value`);
  return !isNegated && inline === "true";
}

function readWholeNumber(name: string, text: string): number {
  const number = Number(text);
  if (!Number.isInteger(number)) throw usageError(`--${name} must be a whole number`);
  return number;
}

/** Takes the text of a flag: the part behind its `=`, or the next word. */
function takeText({ flag, inline }: TypedFlag, words: string[]): string {
  if (inline !== undefined) return inline;
  const next = words.shift();
  if (next === undefined || next.startsWith("--")) throw usageError(`--${flag.name} needs a value`);
  return next;
}

function splitList(text: string): string[] {
  return text
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item !== "");
}

/** Reads the value of a flag. A list grows with each time its flag is given. */
function readValue({ name, type }: Flag, text: string, earlier: Value): Value {
  const list = Array.isArray(earlier) ? earlier : [];
  if (type === "number") return readWholeNumber(name, text);
  if (type === "list") return [...list, ...splitList(text)];
  return type === "repeat" ? [...list, text] : text;
}

/** Reads `--flag value`, `--flag=value`, `--no-flag`, `-h` and bare words. `--` ends the flags. */
export function parseArguments(given: readonly string[], flags: readonly Flag[]): Parsed {
  const end = given.includes("--") ? given.indexOf("--") : given.length;
  const words = given.slice(0, end);
  const parsed: Parsed = { positionals: [], flags: {} };
  for (let word = words.shift(); word !== undefined; word = words.shift()) {
    const typed = findFlag(word, flags);
    if (!typed) parsed.positionals.push(word);
    else if (typed.flag.type === "boolean") parsed.flags[typed.flag.name] = readBoolean(typed);
    else {
      const { flag } = typed;
      parsed.flags[flag.name] = readValue(flag, takeText(typed, words), parsed.flags[flag.name]);
    }
  }
  parsed.positionals.push(...given.slice(end + 1));
  return parsed;
}
