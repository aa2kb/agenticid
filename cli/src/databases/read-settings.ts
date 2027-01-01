import { readList } from "../flags/read-list";
import { readText } from "../flags/read-text";
import { usageError } from "../flags/usage-error";
import type { Context, Flag } from "../types";
import { readJsonFlag } from "./read-json-flag";

/** The flags that hold the settings of a field. */
export const SETTINGS_FLAGS: Flag[] = [
  {
    name: "settings-json",
    type: "string",
    description:
      "Settings as JSON: maxLength; min, max; precision, scale; options; table. Like '{\"maxLength\": 100}'",
  },
  {
    name: "option",
    type: "repeat",
    description: "A choice of a single_select field, <key>:<label> (repeat the flag)",
  },
  { name: "table", type: "string", description: "For a relation field: the table it points at" },
];

type Choice = { key: string; label: string };

function readChoice(text: string): Choice {
  const at = text.indexOf(":");
  if (at < 1) throw usageError(`--option needs <key>:<label>, got "${text}"`);
  return { key: text.slice(0, at).trim(), label: text.slice(at + 1).trim() };
}

/** Reads the settings of a field: `--option` and `--table` on top of `--settings-json`. */
export function readSettings(context: Context): Record<string, unknown> | undefined {
  const message = "--settings-json must be a JSON object, like '{\"maxLength\": 100}'";
  const given = readJsonFlag(context, "settings-json", message);
  const options = readList(context, "option").map((text) => readChoice(text));
  const table = readText(context, "table");
  if (given === undefined && options.length === 0 && table === undefined) return undefined;
  return {
    ...given,
    ...(options.length > 0 ? { options } : {}),
    ...(table === undefined ? {} : { table }),
  };
}
