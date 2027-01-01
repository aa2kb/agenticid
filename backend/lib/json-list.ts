import { parseJson } from "./shared/parse-json";

/** The entries of a stored JSON list; empty when the text holds anything else. */
export function jsonList(text: string): unknown[] {
  const value = parseJson(text);
  return Array.isArray(value) ? value : [];
}
