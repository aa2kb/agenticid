import { isRecord } from "./is-record";
import { parseJson } from "./parse-json";

/** The fields of a stored JSON object; empty when the text holds anything else. */
export function jsonObject(text: string): Record<string, unknown> {
  const value = parseJson(text);
  return isRecord(value) ? value : {};
}
