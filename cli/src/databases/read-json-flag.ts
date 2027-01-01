import { isRecord } from "@/lib/is-record";

import { parseJson } from "../flags/parse-json";
import { readText } from "../flags/read-text";
import { usageError } from "../flags/usage-error";
import type { Context } from "../types";

/** Reads a flag that holds a JSON object. Anything else stops the command with the message. */
export function readJsonFlag(
  context: Context,
  name: string,
  message: string,
): Record<string, unknown> | undefined {
  const text = readText(context, name);
  if (text === undefined) return undefined;
  const value = parseJson(text);
  if (isRecord(value)) return value;
  throw usageError(message);
}
