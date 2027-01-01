import type { Context } from "../types";
import { readNumber } from "./read-number";
import { readText } from "./read-text";

type Page = { limit: number | undefined; cursor: string | undefined };

/** Reads which page of a list is wanted: `--limit` and `--cursor`. */
export function readPage(context: Context): Page {
  return { limit: readNumber(context, "limit"), cursor: readText(context, "cursor") };
}
