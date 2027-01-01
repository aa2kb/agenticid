/**
 * Field types of Databases: names, the fixed physical suffix of each type, settings, and how a value is validated,
 * normalised, stored and shown. Pure (no database, no network), so the server, the CLI and the console share one rule.
 *
 * A field is created from a bare name and a type (`contact_email` + `email`). Its physical column and its public key
 * are `<name>__<suffix>` (`contact_email__email`). `__` is reserved for that join: a bare name never contains it.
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
export const SUFFIX: Record<FieldType, string> = {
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

export const TYPE_LABELS: Record<FieldType, string> = {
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
export const SQL_TYPE: Record<FieldType, "TEXT" | "INTEGER"> = {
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

const SUFFIX_TO_TYPE = new Map(
  Object.entries(SUFFIX).map(([type, suffix]) => [suffix, type as FieldType]),
);

/** Platform and product limits. */
export const LIMITS = {
  /** D1 allows 100 columns per table. */
  maxColumns: 100,
  /** id, created_at, updated_at, created_by, updated_by, archived_at, version: counted against the limit. */
  reservedColumns: 7,
  /** The fields a table can hold (maxColumns minus the reserved ones; archived fields still count). */
  maxFields: 93,
  maxTables: 100,
  nameMax: 40,
  labelMax: 80,
  shortTextMax: 255,
  longTextMax: 100_000,
  optionsMax: 50,
  commentMax: 1000,
  pageDefault: 50,
  pageMax: 200,
  /** One D1 database holds up to 10 GB on Workers Paid. */
  capacityBytes: 10 * 1024 ** 3,
} as const;

// --- Names -----------------------------------------------------------------------------------------------------------

const BARE = /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/;
const FULL = /^([a-z][a-z0-9]*(?:_[a-z0-9]+)*)__([a-z]+)$/;

export type NameCheck = { ok: true; name: string } | { ok: false; message: string };

/** A bare field name or table key: lower case letters, digits and single underscores; starts with a letter. */
export function checkBareName(raw: unknown, what = "name"): NameCheck {
  if (typeof raw !== "string" || !raw) return { ok: false, message: `Give the ${what}` };
  if (raw.includes("__")) {
    return {
      ok: false,
      message: `The ${what} "${raw}" contains "__", which is reserved. Give the bare ${what} and the type separately; the column becomes ${what === "name" ? "<name>__<type>" : "that name"}`,
    };
  }
  if (raw.length > LIMITS.nameMax) {
    return { ok: false, message: `The ${what} can have up to ${LIMITS.nameMax} characters` };
  }
  if (!BARE.test(raw)) {
    return {
      ok: false,
      message: `The ${what} "${raw}" must use lower case letters, digits and single underscores, and start with a letter`,
    };
  }
  return { ok: true, name: raw };
}

export const fullName = (name: string, type: FieldType) => `${name}__${SUFFIX[type]}`;

/** `contact_email__email` into its parts, or null when it is not a full field key. */
export function parseFullName(key: string): { name: string; type: FieldType } | null {
  const match = FULL.exec(key);
  if (!match) return null;
  const type = SUFFIX_TO_TYPE.get(match[2]!);
  return type ? { name: match[1]!, type } : null;
}

/** "Contact email" from `contact_email`: the label the console shows, derived from the bare name. */
export const labelFromName = (name: string) => {
  const spaced = name.replaceAll("_", " ");
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
};

/** A bare name suggested from a label typed in the console. */
export const nameFromLabel = (label: string) =>
  label
    .normalize("NFKD")
    .replaceAll(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "_")
    .replace(/^[^a-z]+/, "")
    .replaceAll(/_+$/g, "")
    .slice(0, LIMITS.nameMax);

// --- Settings --------------------------------------------------------------------------------------------------------

export type SelectOption = { key: string; label: string };
export type Settings = {
  maxLength?: number;
  min?: number;
  max?: number;
  precision?: number;
  scale?: number;
  options?: SelectOption[];
  /** relation: the key of the table in the same database. */
  table?: string;
};

export type Problem = { ok: false; message: string };
const bad = (message: string): Problem => ({ ok: false, message });

const OPTION_KEY = /^[a-z0-9][a-z0-9_-]{0,39}$/;

/** Validates and completes the settings of a type; rejects settings the type does not have. */
export function cleanSettings(
  type: FieldType,
  raw: unknown,
): { ok: true; settings: Settings } | Problem {
  const input = (raw ?? {}) as Record<string, unknown>;
  if (typeof input !== "object" || Array.isArray(input)) return bad("settings must be an object");
  const allowed: Record<FieldType, string[]> = {
    short_text: ["maxLength"],
    long_text: ["maxLength"],
    integer: ["min", "max"],
    decimal: ["precision", "scale", "min", "max"],
    email: [],
    phone: [],
    url: [],
    date: [],
    timestamp: [],
    checkbox: [],
    single_select: ["options"],
    person: [],
    relation: ["table"],
  };
  for (const key of Object.keys(input)) {
    if (!allowed[type].includes(key)) {
      return bad(`${key} is not a setting of ${TYPE_LABELS[type]} fields`);
    }
  }
  const int = (key: string, low: number, high: number) => {
    const value = input[key];
    if (value === undefined || value === null) return undefined;
    if (typeof value !== "number" || !Number.isSafeInteger(value) || value < low || value > high) {
      return bad(`${key} must be a whole number from ${low} to ${high}`);
    }
    return value;
  };
  const settings: Settings = {};
  if (type === "short_text" || type === "long_text") {
    const cap = type === "short_text" ? LIMITS.shortTextMax : LIMITS.longTextMax;
    const maxLength = int("maxLength", 1, cap);
    if (typeof maxLength === "object") return maxLength;
    settings.maxLength = maxLength ?? cap;
  }
  if (type === "integer") {
    const min = int("min", Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER);
    const max = int("max", Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER);
    if (typeof min === "object") return min;
    if (typeof max === "object") return max;
    if (min !== undefined && max !== undefined && min > max) return bad("min cannot be above max");
    if (min !== undefined) settings.min = min;
    if (max !== undefined) settings.max = max;
  }
  if (type === "decimal") {
    const precision = int("precision", 1, 18);
    if (typeof precision === "object") return precision;
    const scale = int("scale", 0, 18);
    if (typeof scale === "object") return scale;
    settings.precision = precision ?? 18;
    settings.scale = scale ?? Math.min(2, settings.precision);
    if (settings.scale > settings.precision) return bad("scale cannot be above precision");
    for (const key of ["min", "max"] as const) {
      const value = input[key];
      if (value === undefined || value === null) continue;
      if (typeof value !== "string") {
        return bad(`${key} must be a decimal written as text, like "0.00"`);
      }
      const parsed = parseDecimal(value, settings.precision, settings.scale);
      if ("message" in parsed) return bad(`${key}: ${parsed.message}`);
      settings[key] = Number(parsed.stored);
    }
    if (settings.min !== undefined && settings.max !== undefined && settings.min > settings.max) {
      return bad("min cannot be above max");
    }
  }
  if (type === "single_select") {
    const options = input.options;
    if (!Array.isArray(options) || options.length === 0) {
      return bad("options needs at least one option");
    }
    if (options.length > LIMITS.optionsMax) {
      return bad(`A select can have up to ${LIMITS.optionsMax} options`);
    }
    const seen = new Set<string>();
    const cleaned: SelectOption[] = [];
    for (const option of options) {
      const o = (
        typeof option === "string"
          ? { key: nameFromLabel(option).replaceAll("_", "-"), label: option }
          : option
      ) as Record<string, unknown>;
      const key = typeof o?.key === "string" ? o.key : "";
      const label = typeof o?.label === "string" && o.label.trim() ? o.label.trim() : key;
      if (!OPTION_KEY.test(key)) {
        return bad(
          `Option key "${key}" must use lower case letters, digits, "-" and "_" (up to 40 characters)`,
        );
      }
      if (label.length > LIMITS.labelMax) {
        return bad(`Option labels can have up to ${LIMITS.labelMax} characters`);
      }
      if (seen.has(key)) return bad(`Option key "${key}" is used twice`);
      seen.add(key);
      cleaned.push({ key, label });
    }
    settings.options = cleaned;
  }
  if (type === "relation") {
    const table = checkBareName(input.table, "table");
    if (!table.ok) return bad(`table: ${table.message}`);
    settings.table = table.name;
  }
  return { ok: true, settings };
}

// --- Values ----------------------------------------------------------------------------------------------------------

/** What a value is stored as in D1. */
export type Stored = string | number | null;
/** What the API and CLI show. */
export type Shown = string | number | boolean | null;

type Parsed = { ok: true; stored: Stored } | Problem;

export type Rules = { type: FieldType; settings: Settings; required: boolean };

export function parseDecimal(
  text: string,
  precision: number,
  scale: number,
): { stored: number } | { message: string } {
  const match = /^(-)?(\d+)(?:\.(\d+))?$/.exec(text.trim());
  if (!match) return { message: 'must be a decimal written as text, like "12.50"' };
  const whole = match[2]!.replace(/^0+(?=\d)/, "");
  const fraction = match[3] ?? "";
  if (fraction.length > scale) return { message: `has more than ${scale} decimal places` };
  if (whole.replace(/^0+$/, "").length > precision - scale) {
    return { message: `has more than ${precision - scale} digits before the decimal point` };
  }
  const digits = whole + fraction.padEnd(scale, "0");
  const stored = Number(digits) * (match[1] && Number(digits) !== 0 ? -1 : 1);
  if (!Number.isSafeInteger(stored)) return { message: "is too large" };
  return { stored };
}

export function showDecimal(stored: number, scale: number): string {
  const negative = stored < 0;
  const digits = String(Math.abs(stored)).padStart(scale + 1, "0");
  const whole = digits.slice(0, digits.length - scale);
  const fraction = scale ? `.${digits.slice(digits.length - scale)}` : "";
  return `${negative ? "-" : ""}${whole}${fraction}`;
}

const EMAIL = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_TIME =
  /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:?\d{2})$/i;

/** Validates one value against a field's rules. `null` means empty. `undefined` is handled by the caller. */
export function parseValue(rules: Rules, value: unknown): Parsed {
  const { type, settings } = rules;
  if (value === null) return rules.required ? bad("is required") : { ok: true, stored: null };
  switch (type) {
    case "short_text":
    case "long_text": {
      if (typeof value !== "string") return bad("must be text");
      const text = value.normalize("NFC");
      if (rules.required && !text.trim()) return bad("is required and cannot be blank");
      if (text.length > (settings.maxLength ?? 0)) {
        return bad(`can have up to ${settings.maxLength} characters`);
      }
      if (type === "short_text" && /[\r\n]/.test(text)) {
        return bad("must be one line; use a long text field for several lines");
      }
      return { ok: true, stored: text };
    }
    case "integer": {
      if (typeof value !== "number" || !Number.isSafeInteger(value)) {
        return bad("must be a whole number");
      }
      if (settings.min !== undefined && value < settings.min) {
        return bad(`must be at least ${settings.min}`);
      }
      if (settings.max !== undefined && value > settings.max) {
        return bad(`must be at most ${settings.max}`);
      }
      return { ok: true, stored: value };
    }
    case "decimal": {
      if (typeof value !== "string") return bad('must be a decimal written as text, like "12.50"');
      const parsed = parseDecimal(value, settings.precision ?? 18, settings.scale ?? 2);
      if ("message" in parsed) return bad(parsed.message);
      if (settings.min !== undefined && parsed.stored < settings.min) {
        return bad(`must be at least ${showDecimal(settings.min, settings.scale ?? 2)}`);
      }
      if (settings.max !== undefined && parsed.stored > settings.max) {
        return bad(`must be at most ${showDecimal(settings.max, settings.scale ?? 2)}`);
      }
      return { ok: true, stored: parsed.stored };
    }
    case "email": {
      if (typeof value !== "string") return bad("must be an email address");
      const email = value.trim().toLowerCase();
      if (email.length > 254 || !EMAIL.test(email)) {
        return bad("must be an email address like name@example.com");
      }
      return { ok: true, stored: email };
    }
    case "phone": {
      if (typeof value !== "string") {
        return bad("must be an international phone number like +14155550123");
      }
      const text = value.trim();
      if (!text.startsWith("+") || !/^\+[\d\s().-]+$/.test(text)) {
        return bad("must be an international phone number starting with +, like +14155550123");
      }
      const digits = text.slice(1).replaceAll(/\D/g, "");
      if (digits.length < 8 || digits.length > 15 || digits.startsWith("0")) {
        return bad("must be an international phone number with 8 to 15 digits");
      }
      return { ok: true, stored: `+${digits}` };
    }
    case "url": {
      if (typeof value !== "string") {
        return bad("must be a web address starting with http:// or https://");
      }
      let url: URL;
      try {
        url = new URL(value.trim());
      } catch {
        return bad("must be a web address starting with http:// or https://");
      }
      if (url.protocol !== "http:" && url.protocol !== "https:") {
        return bad("must start with http:// or https://");
      }
      if (url.href.length > 2000) return bad("can have up to 2000 characters");
      return { ok: true, stored: url.href };
    }
    case "date": {
      const match = typeof value === "string" ? ISO_DATE.exec(value) : null;
      if (!match) return bad("must be a date like 2026-12-31");
      const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
      const check = new Date(Date.UTC(y, m - 1, d));
      if (
        check.getUTCFullYear() !== y ||
        check.getUTCMonth() !== m - 1 ||
        check.getUTCDate() !== d
      ) {
        return bad("is not a real date");
      }
      return { ok: true, stored: value as string };
    }
    case "timestamp": {
      if (typeof value !== "string" || !ISO_TIME.test(value.trim())) {
        return bad("must be a date and time with a time zone, like 2026-12-31T09:30:00Z");
      }
      const ms = Date.parse(value.trim().replace(" ", "T"));
      if (Number.isNaN(ms)) return bad("is not a real date and time");
      return { ok: true, stored: ms };
    }
    case "checkbox": {
      if (typeof value !== "boolean") return bad("must be true or false");
      return { ok: true, stored: value ? 1 : 0 };
    }
    case "single_select": {
      if (typeof value !== "string" || !settings.options?.some((o) => o.key === value)) {
        return bad(`must be one of: ${(settings.options ?? []).map((o) => o.key).join(", ")}`);
      }
      return { ok: true, stored: value };
    }
    case "person": {
      if (typeof value !== "string" || !value) return bad("must be the id of an agent (ag_…)");
      return { ok: true, stored: value };
    }
    case "relation": {
      if (typeof value !== "string" || !value) {
        return bad(`must be the id of a row in ${settings.table}`);
      }
      return { ok: true, stored: value };
    }
  }
}

/** The stored value as the API and CLI show it. */
export function showValue(rules: Pick<Rules, "type" | "settings">, stored: unknown): Shown {
  if (stored === null || stored === undefined) return null;
  switch (rules.type) {
    case "integer": {
      return Number(stored);
    }
    case "decimal": {
      return showDecimal(Number(stored), rules.settings.scale ?? 2);
    }
    case "timestamp": {
      return new Date(Number(stored)).toISOString();
    }
    case "checkbox": {
      return Number(stored) === 1;
    }
    default: {
      return String(stored);
    }
  }
}

/** A value as the console's grid shows it (select options by label, timestamps in the browser's own zone). */
export function displayValue(rules: Pick<Rules, "type" | "settings">, shown: Shown): string {
  if (shown === null) return "";
  if (rules.type === "checkbox") return shown ? "Yes" : "No";
  if (rules.type === "single_select") {
    return rules.settings.options?.find((o) => o.key === shown)?.label ?? String(shown);
  }
  if (rules.type === "timestamp") return new Date(String(shown)).toLocaleString();
  return String(shown);
}

// --- Field definitions (catalog rows as the API shows them) -----------------------------------------------------------

export type FieldDef = {
  id: string;
  /** The bare name: `contact_email`. */
  name: string;
  type: FieldType;
  /** The full, public and physical key: `contact_email__email`. */
  key: string;
  label: string;
  required: boolean;
  default: Shown;
  settings: Settings;
  position: number;
  archived: boolean;
  /** When the definition last changed (ms). Carried by schema edits so a stale one is refused. */
  updatedAt?: number;
};
