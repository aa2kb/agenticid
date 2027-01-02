import type { FieldDef, Stored } from "@/lib/databases/field-def";
import type { FieldType } from "@/lib/databases/field-types";
import { parseValue } from "@/lib/databases/parse-value";

import { ident } from "./ident";
import { inCondition } from "./in-condition";
import { invalidInput } from "./invalid-input";
import { likePattern } from "./like-pattern";
import type { Condition } from "./store";
import { TEXT_TYPES } from "./text-types";

/** The operators that compare a field with a value. */
export type Comparison = "eq" | "neq" | "gt" | "gte" | "lt" | "lte" | "contains" | "in";

const SQL_OPERATORS: Readonly<Record<Exclude<Comparison, "contains" | "in">, string>> = {
  eq: "=",
  neq: "<>",
  gt: ">",
  gte: ">=",
  lt: "<",
  lte: "<=",
};
/** Types without an order: larger and smaller mean nothing for them. */
const UNORDERED: ReadonlySet<FieldType> = new Set<FieldType>([
  "checkbox",
  "single_select",
  "person",
  "relation",
]);

const refuse = (field: FieldDef, message: string): Error =>
  invalidInput(`filter ${field.key}: ${message}`, "invalid_filter");

/** The JSON value a text from a query string stands for. */
function readText({ type }: FieldDef, text: string): unknown {
  if (type === "integer") return Number(text);
  if (type !== "checkbox") return text;
  if (text === "true") return true;
  return text === "false" ? false : text;
}

function storedValue(field: FieldDef, text: string): Stored {
  const parsed = parseValue({ ...field, required: false }, readText(field, text));
  if (!parsed.ok) throw refuse(field, parsed.message);
  return parsed.stored;
}

/** The condition of a filter that compares a field with a value, such as `status__select:eq:open`. */
export function fieldFilter(field: FieldDef, comparison: Comparison, text: string): Condition {
  if (comparison === "contains") {
    if (!TEXT_TYPES.has(field.type)) throw refuse(field, "contains works on text fields");
    return { sql: `${ident(field.key)} LIKE ? ESCAPE '\\'`, params: [likePattern(text)] };
  }
  if (comparison === "in") {
    const parts = text.split(",").filter((part) => part !== "");
    if (parts.length === 0) throw refuse(field, "in needs values separated by commas");
    return inCondition(
      field.key,
      parts.map((part) => storedValue(field, part)),
    );
  }
  const isEquality = comparison === "eq" || comparison === "neq";
  if (!isEquality && UNORDERED.has(field.type)) {
    throw refuse(field, `${comparison} does not apply to ${field.type} fields`);
  }
  return {
    sql: `${ident(field.key)} ${SQL_OPERATORS[comparison]} ?`,
    params: [storedValue(field, text)],
  };
}
