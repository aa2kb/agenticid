/**
 * The field types of Databases. A field is created from a bare name and a type (`contact_email` + `email`). Its
 * physical column and its public key are `<name>__<suffix>` (`contact_email__email`). `__` is reserved for that join:
 * a bare name never contains it. Everything in this folder is pure (no database, no network), so the server, the CLI
 * and the console share one rule.
 */
export const FIELD_TYPES = [
  "short_text",
  "long_text",
  "integer",
  "decimal",
  "email",
  "phone",
  "url",
  "date",
  "timestamp",
  "checkbox",
  "single_select",
  "person",
  "relation",
] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

/** The fixed, documented suffix of each type. */
export const SUFFIX: Readonly<Record<FieldType, string>> = {
  short_text: "text",
  long_text: "longtext",
  integer: "integer",
  decimal: "decimal",
  email: "email",
  phone: "phone",
  url: "url",
  date: "date",
  timestamp: "timestamp",
  checkbox: "checkbox",
  single_select: "select",
  person: "person",
  relation: "relation",
};

export const TYPE_LABELS: Readonly<Record<FieldType, string>> = {
  short_text: "Short text",
  long_text: "Long text",
  integer: "Integer",
  decimal: "Decimal",
  email: "Email",
  phone: "Phone",
  url: "URL",
  date: "Date",
  timestamp: "Date and time",
  checkbox: "Checkbox",
  single_select: "Single select",
  person: "Person or agent",
  relation: "Relation",
};

/** The SQLite column type each field type is stored as. */
export const SQL_TYPE: Readonly<Record<FieldType, "TEXT" | "INTEGER">> = {
  short_text: "TEXT",
  long_text: "TEXT",
  integer: "INTEGER",
  decimal: "INTEGER", // the value times 10^scale: exact, and sorts as a number
  email: "TEXT",
  phone: "TEXT",
  url: "TEXT",
  date: "TEXT", // YYYY-MM-DD
  timestamp: "INTEGER", // milliseconds since 1970-01-01T00:00:00Z
  checkbox: "INTEGER", // 0 or 1
  single_select: "TEXT",
  person: "TEXT",
  relation: "TEXT",
};
