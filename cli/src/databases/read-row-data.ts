import { parseFullName } from "@/lib/databases/parse-full-name";

import { readList } from "../flags/read-list";
import { usageError } from "../flags/usage-error";
import type { Context, Flag } from "../types";
import { readJsonFlag } from "./read-json-flag";
import { readTypedValue } from "./read-typed-value";

/** The flags that hold the values of a row. */
export const DATA_FLAGS: Flag[] = [
  {
    name: "data",
    type: "string",
    description: "The row as a JSON object with full field keys, like '{\"units__integer\": 12}'",
  },
  {
    name: "set",
    type: "repeat",
    description:
      "One value, <full key>=<value> (repeat the flag). Whole numbers and true/false follow the key's type; `null` empties the field",
  },
];

const NOT_AN_OBJECT =
  "--data must be a JSON object keyed by full field keys, like '{\"units__integer\": 12}'";

function readPair(pair: string): [key: string, value: unknown] {
  const at = pair.indexOf("=");
  if (at < 1) throw usageError(`--set needs <full key>=<value>, got "${pair}"`);
  const key = pair.slice(0, at).trim();
  return [key, readTypedValue(parseFullName(key)?.type, pair.slice(at + 1))];
}

/** Reads the values of a row from `--data` and `--set`. A --set wins over the same key in --data. */
export function readRowData(context: Context): Record<string, unknown> {
  const data = readJsonFlag(context, "data", NOT_AN_OBJECT);
  const pairs = readList(context, "set").map((pair) => readPair(pair));
  return { ...data, ...Object.fromEntries(pairs) };
}
