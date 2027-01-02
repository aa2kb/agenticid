import type { FieldDef } from "@/lib/databases/field-def";
/**
 * SQL for the user's tables, built only from validated identifiers (lower case letters, digits, underscores) and bound
 * values. The only values written into SQL text are the defaults and checks of DDL (CREATE/ALTER cannot bind), and those
 * are numbers that passed Number.isSafeInteger or strings with every quote doubled.
 */
import { SQL_TYPE } from "@/lib/databases/field-types";
import type { FieldType } from "@/lib/databases/field-types";

import { ident } from "./ident";

/** A field as a column. `storedDefault` is the stored form of its default, set by the service from a validated value. */
export type ColumnSpec = Pick<FieldDef, "key" | "type" | "required" | "settings" | "archived"> & {
  storedDefault: string | number | null;
};

const DEFAULT_MAX_LENGTH = 255;

function literal(value: string | number): string {
  if (typeof value === "string") return `'${value.replaceAll("'", "''")}'`;
  if (!Number.isSafeInteger(value)) throw new TypeError("Unsafe number literal");
  return String(value);
}

type Constraints = (column: string, field: ColumnSpec) => string[];

/** A check that lets an empty cell through. */
const checkFilled = (column: string, condition: string): string =>
  `CHECK (${column} IS NULL OR ${condition})`;

const textConstraints: Constraints = (column, { required, settings }) => {
  const max = literal(settings.maxLength ?? DEFAULT_MAX_LENGTH);
  const length = checkFilled(column, `length(${column}) <= ${max}`);
  return required ? [length, `CHECK (length(trim(${column})) > 0)`] : [length];
};

const numberConstraints: Constraints = (column, { settings: { min, max } }) => [
  ...(min === undefined ? [] : [checkFilled(column, `${column} >= ${literal(min)}`)]),
  ...(max === undefined ? [] : [checkFilled(column, `${column} <= ${literal(max)}`)]),
];

const selectConstraints: Constraints = (column, { settings }) => {
  const keys = (settings.options ?? []).map((option) => literal(option.key));
  return [checkFilled(column, `${column} IN (${keys.join(", ")})`)];
};

const CONSTRAINTS: Readonly<Partial<Record<FieldType, Constraints>>> = {
  short_text: textConstraints,
  long_text: textConstraints,
  integer: numberConstraints,
  decimal: numberConstraints,
  email: (column) => [checkFilled(column, `${column} LIKE '%_@_%'`)],
  phone: (column) => [checkFilled(column, `${column} LIKE '+%'`)],
  url: (column) => [checkFilled(column, `${column} LIKE 'http://%' OR ${column} LIKE 'https://%'`)],
  date: (column) => [checkFilled(column, `date(${column}) = ${column}`)],
  checkbox: (column) => [checkFilled(column, `${column} IN (0, 1)`)],
  single_select: selectConstraints,
  relation: (_, { settings }) => [
    `REFERENCES ${ident(settings.table ?? "")} ("id") ON DELETE RESTRICT`,
  ],
};

/** A field's column definition. An archived field keeps its type and default but loses its constraints. */
export function columnSql(field: ColumnSpec): string {
  const column = ident(field.key);
  const { archived, required, storedDefault, type } = field;
  const parts = [column, SQL_TYPE[type]];
  if (!archived && required) parts.push("NOT NULL");
  if (storedDefault !== null) parts.push(`DEFAULT ${literal(storedDefault)}`);
  if (!archived) parts.push(...(CONSTRAINTS[type]?.(column, field) ?? []));
  return parts.join(" ");
}
