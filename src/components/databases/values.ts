/** Pure helpers of the Databases screen: how values travel between the API, the forms and the grid. */
import { displayValue, parseValue, type FieldDef, type Shown } from "@/lib/databases/fields";
import type { Directory } from "./directory";
import type { Row, Usage } from "@/lib/databases/types";

const UNITS = ["B", "KiB", "MiB", "GiB", "TiB"];

/** "1.5 GiB": binary units, one decimal under 10. */
export function formatBytes(bytes: number): string {
  let value = Math.max(0, bytes);
  let unit = 0;
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const text = unit === 0 || value >= 10 ? Math.round(value).toString() : value.toFixed(1).replace(/\.0$/, "");
  return `${text} ${UNITS[unit]}`;
}

export const formatWhen = (ms: number): string => new Date(ms).toLocaleString();

export const formatCount = (n: number): string => n.toLocaleString("en-US");

/** The row range the toolbar shows: "1-50 of 25,000 rows" (loaded rows of the total). */
export function rowsLabel(loaded: number, total: number | null): string {
  if (total === null) return loaded === 0 ? "No rows" : `${formatCount(loaded)} rows`;
  if (total === 0) return "No rows";
  return `${loaded < total ? `1-${formatCount(loaded)} of ` : ""}${formatCount(total)} ${total === 1 ? "row" : "rows"}`;
}

// --- Forms -----------------------------------------------------------------------------------------------------------

export type DraftValue = string | boolean;
export type Draft = Record<string, DraftValue>;

const pad = (n: number) => String(n).padStart(2, "0");

/** A `datetime-local` input's text from an ISO timestamp, in the browser's own zone. */
export function toLocalInput(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** What a form input holds for a stored value. */
export function toDraftValue(field: FieldDef, shown: Shown | undefined): DraftValue {
  if (field.type === "checkbox") return shown === true;
  if (shown === null || shown === undefined) return "";
  if (field.type === "timestamp") return toLocalInput(String(shown));
  return String(shown);
}

/** A form for a new row starts from each field's default; for an existing row, from its values. */
export function draftFor(fields: FieldDef[], row?: Row | null): Draft {
  const draft: Draft = {};
  for (const field of fields) draft[field.key] = toDraftValue(field, row ? row.data[field.key] : field.default);
  return draft;
}

/** The JSON value an input's content stands for; null is an empty input. Wrong text is passed on for the rules to refuse. */
export function toValue(field: FieldDef, input: DraftValue | undefined): unknown {
  if (field.type === "checkbox") return input === true;
  const text = typeof input === "string" ? input : "";
  if (text.trim() === "") return null;
  switch (field.type) {
    case "integer":
      return /^-?\d+$/.test(text.trim()) ? Number(text.trim()) : text;
    case "decimal":
      return text.trim();
    case "timestamp": {
      const date = new Date(text);
      return Number.isNaN(date.getTime()) ? text : date.toISOString();
    }
    case "short_text":
    case "long_text":
      return text;
    default:
      return text.trim();
  }
}

export type Checked = { data: Record<string, unknown>; errors: Record<string, string> };

/**
 * Checks a draft with the same rules the server applies. For a new row every filled field is sent (an empty one is left
 * out, so its default applies); for an edit only the fields in `only` are sent (empty ones as null).
 */
export function checkDraft(fields: FieldDef[], draft: Draft, only?: ReadonlySet<string>): Checked {
  const data: Record<string, unknown> = {};
  const errors: Record<string, string> = {};
  for (const field of fields) {
    if (only && !only.has(field.key)) continue;
    const value = toValue(field, draft[field.key]);
    const parsed = parseValue({ type: field.type, settings: field.settings, required: field.required }, value);
    if (!parsed.ok) {
      errors[field.key] = `${field.label} ${parsed.message}`;
      continue;
    }
    if (value === null && !only) continue;
    data[field.key] = value;
  }
  return { data, errors };
}

/** The keys whose draft differs from what the row holds. */
export function changedKeys(fields: FieldDef[], row: Row, draft: Draft): Set<string> {
  const changed = new Set<string>();
  for (const field of fields) {
    const before = toDraftValue(field, row.data[field.key]);
    if ((draft[field.key] ?? (field.type === "checkbox" ? false : "")) !== before) changed.add(field.key);
  }
  return changed;
}

/** Puts a server refusal (422 naming a full key) on that field when the key is one of ours. */
export function errorForField(fields: FieldDef[], message: string): { key: string; message: string } | null {
  const field = fields.find((f) => message.includes(f.key));
  return field ? { key: field.key, message: message.replace(field.key, field.label) } : null;
}

// --- Field helpers ---------------------------------------------------------------------------------------------------

/** What the new fields' name will look like in the API: the full key. */
export const columnLabel = (field: FieldDef) => field.label || field.name;

export function activeFields(fields: FieldDef[]): FieldDef[] {
  return fields.filter((f) => !f.archived).sort((a, b) => a.position - b.position);
}

/** The first text-like field is what names a row (its title in the grid, the record's heading, a relation's label). */
export function titleField(fields: FieldDef[]): FieldDef | null {
  return fields.find((f) => f.type === "short_text" || f.type === "email") ?? null;
}

export function rowTitle(fields: FieldDef[], row: Row): string {
  const field = titleField(fields);
  const value = field ? row.data[field.key] : null;
  return typeof value === "string" && value ? value : row.id;
}

/** One line for an activity entry's change: `Units: 3 to 5`. */
export function describeChange(fields: FieldDef[], change: unknown): string {
  const c = (change ?? {}) as { key?: unknown; from?: unknown; to?: unknown };
  const key = typeof c.key === "string" ? c.key : "";
  const field = fields.find((f) => f.key === key);
  const show = (value: unknown) => (value === null || value === undefined || value === "" ? "empty" : String(value));
  return `${field ? field.label : key}: ${show(c.from)} to ${show(c.to)}`;
}

export const ACTION_LABELS: Record<string, string> = {
  "row.created": "Created the record",
  "row.updated": "Changed the record",
  "row.archived": "Archived the record",
  "comment.removed": "Removed a comment",
};

export const actionLabel = (action: string) => ACTION_LABELS[action] ?? action.replaceAll(/[._]/g, " ");

/** What the ring says in words: the same text serves the tooltip, the screen reader and the overview. */
export function usageSummary(usage: Usage): string {
  if (usage.state === "unavailable" || usage.usedBytes === null) return `Storage use isn't available right now. Limit ${formatBytes(usage.limitBytes)}.`;
  const available = usage.availableBytes === null ? "" : `, ${formatBytes(usage.availableBytes)} available`;
  const stale = usage.state === "stale" ? " This is the last measurement, taken" + (usage.measuredAt ? ` ${formatWhen(usage.measuredAt)}` : "") + "." : "";
  return `${formatBytes(usage.usedBytes)} used${available} of ${formatBytes(usage.limitBytes)}.${stale}`;
}


// --- Cells -------------------------------------------------------------------------------------------------------------

/** What the cells need besides the row: relation labels of the page and the names of agents. */
export type CellContext = { labels: Record<string, Record<string, string>>; directory: Directory };

/** The text a value stands for, as the grid, the record's read view and a tooltip show it. */
export function cellText(field: FieldDef, value: Shown, context: CellContext): string {
  if (value === null || value === undefined) return "";
  if (field.type === "relation") return context.labels[field.key]?.[String(value)] ?? String(value);
  if (field.type === "person") return context.directory.nameOf(String(value));
  return displayValue(field, value);
}
