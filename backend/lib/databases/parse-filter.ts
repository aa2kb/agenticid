import { fieldFilter } from "./field-filter";
import { ident } from "./ident";
import { inCondition } from "./in-condition";
import { invalidInput } from "./invalid-input";
import type { TableDef } from "./load-catalog";
import { resolveKey } from "./resolve-key";
import type { Condition } from "./store";

const OPERATORS = [
  "eq",
  "neq",
  "gt",
  "gte",
  "lt",
  "lte",
  "contains",
  "in",
  "empty",
  "notempty",
] as const;
type Operator = (typeof OPERATORS)[number];
type Filter = { key: string; operator: Operator; value: string };

const refuse = (filter: string, message: string): Error =>
  invalidInput(`filter "${filter}": ${message}`, "invalid_filter");

/** Splits `<field>:<operator>[:<value>]`; the value may hold colons itself. */
function splitFilter(filter: string): Filter {
  const [key = "", word, ...value] = filter.split(":");
  if (key === "" || word === undefined) {
    throw refuse(filter, "write it as <field>:<operator>[:<value>], like status__select:eq:open");
  }
  const operator = OPERATORS.find((known) => known === word);
  if (!operator) throw refuse(filter, `operator must be one of ${OPERATORS.join(", ")}`);
  return { key, operator, value: value.join(":") };
}

/** The row's own id is not a field: it can only be looked up. */
function idFilter(filter: string, { operator, value }: Filter): Condition {
  if (operator === "eq") return { sql: `${ident("id")} = ?`, params: [value] };
  if (operator === "in") return inCondition("id", value.split(","));
  throw refuse(filter, "id supports eq and in");
}

/** A filter of a list of rows, such as `status__select:eq:open`, as a condition on the table. */
export function parseFilter(table: TableDef, filter: string): Condition {
  const parts = splitFilter(filter);
  const { key, operator, value } = parts;
  const field = key === "id" ? undefined : resolveKey(table, key);
  const column = ident(field?.key ?? "id");
  if (operator === "empty") return { sql: `${column} IS NULL`, params: [] };
  if (operator === "notempty") return { sql: `${column} IS NOT NULL`, params: [] };
  return field ? fieldFilter(field, operator, value) : idFilter(filter, parts);
}
