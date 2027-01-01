import { isRecord } from "@/lib/is-record";

import { parseJson } from "../flags/parse-json";
import { readList } from "../flags/read-list";
import { readText } from "../flags/read-text";
import { usageError } from "../flags/usage-error";
import type { Context } from "../types";
import { checkPlainName } from "./check-plain-name";

const NOT_A_LIST =
  '--fields-json must be a JSON list of fields, like \'[{"name":"customer","type":"short_text"}]\'';

type FirstField = { name: string; type: string; required: true | undefined };

/** Reads `<name>:<type>[:required]`. */
function readField(text: string): FirstField {
  const [name = "", type = "", rule = "required", ...extra] = text.split(":");
  const isRead = name !== "" && type !== "" && rule === "required" && extra.length === 0;
  if (!isRead) throw usageError(`--field needs <name>:<type>[:required], got "${text}"`);
  checkPlainName(name, "field");
  return { name, type, required: text.split(":").length > 2 ? true : undefined };
}

function readJsonFields(text: string): unknown[] {
  const fields = parseJson(text);
  if (!Array.isArray(fields)) throw usageError(NOT_A_LIST);
  for (const field of fields) {
    if (isRecord(field) && typeof field.name === "string") checkPlainName(field.name, "field");
  }
  return fields;
}

/** Reads the first fields of a table, from `--field` or `--fields-json`. */
export function readFirstFields(context: Context): unknown[] | undefined {
  const json = readText(context, "fields-json");
  const given = readList(context, "field");
  if (json !== undefined && given.length > 0) {
    throw usageError("Give --fields-json or --field, not both");
  }
  if (json !== undefined) return readJsonFields(json);
  return given.length > 0 ? given.map((text) => readField(text)) : undefined;
}
