/**
 * How a person looks at a table: the order and widths of its columns, kept in this browser only (per database and per
 * table, never per agent), plus the pure helpers that turn the sort and filter pickers into API parameters.
 */
import type { FieldDef, FieldType } from "./fields";

export type ColumnView = { order: string[]; widths: Record<string, number> };
export const EMPTY_VIEW: ColumnView = { order: [], widths: {} };

export const MIN_WIDTH = 96;
export const MAX_WIDTH = 640;
export const DEFAULT_WIDTH = 180;

export const viewKey = (databaseId: string, tableKey: string) => `agenticid:databases:columns:v1:${databaseId}:${tableKey}`;

export const clampWidth = (width: number) => Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Math.round(width)));

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const browserStore = (): Store | null => {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null; // Storage blocked (private mode, policy): the view just is not remembered.
  }
};

/** What was saved for this table, cleaned so a damaged or old entry can never break the grid. */
export function readView(databaseId: string, tableKey: string, store: Store | null = browserStore()): ColumnView {
  if (!store) return EMPTY_VIEW;
  try {
    const raw = store.getItem(viewKey(databaseId, tableKey));
    if (!raw) return EMPTY_VIEW;
    const parsed = JSON.parse(raw) as { order?: unknown; widths?: unknown };
    const order = Array.isArray(parsed.order) ? parsed.order.filter((key): key is string => typeof key === "string") : [];
    const widths: Record<string, number> = {};
    if (parsed.widths && typeof parsed.widths === "object") {
      for (const [key, value] of Object.entries(parsed.widths)) if (typeof value === "number" && Number.isFinite(value)) widths[key] = clampWidth(value);
    }
    return { order, widths };
  } catch {
    return EMPTY_VIEW;
  }
}

export function writeView(databaseId: string, tableKey: string, view: ColumnView, store: Store | null = browserStore()): void {
  if (!store) return;
  try {
    if (view.order.length === 0 && Object.keys(view.widths).length === 0) store.removeItem(viewKey(databaseId, tableKey));
    else store.setItem(viewKey(databaseId, tableKey), JSON.stringify(view));
  } catch {
    // Quota or policy: ignore, the layout is a convenience.
  }
}

export function resetView(databaseId: string, tableKey: string, store: Store | null = browserStore()): void {
  if (!store) return;
  try {
    store.removeItem(viewKey(databaseId, tableKey));
  } catch {
    // Nothing to do.
  }
}

/** The table's field keys in the saved order; fields the saved order does not know (added since) follow in their own order. */
export function orderKeys(keys: string[], saved: string[]): string[] {
  const known = new Set(keys);
  const placed = saved.filter((key, index) => known.has(key) && saved.indexOf(key) === index);
  const placedSet = new Set(placed);
  return [...placed, ...keys.filter((key) => !placedSet.has(key))];
}

/** Moves one key one place left (-1) or right (1); returns the same order when it cannot move. */
export function moveKey(order: string[], key: string, by: -1 | 1): string[] {
  const from = order.indexOf(key);
  const to = from + by;
  if (from < 0 || to < 0 || to >= order.length) return order;
  const next = [...order];
  next.splice(from, 1);
  next.splice(to, 0, key);
  return next;
}

/** Moves `key` to the place `target` holds (drag and drop): dragged left it lands before it, dragged right after it. */
export function moveTo(order: string[], key: string, target: string): string[] {
  const from = order.indexOf(key);
  const to = order.indexOf(target);
  if (from < 0 || to < 0 || from === to) return order;
  const next = [...order];
  next.splice(from, 1);
  next.splice(to, 0, key);
  return next;
}

// --- Sorting and filtering -------------------------------------------------------------------------------------------

export type Sort = { key: string; desc: boolean } | null;

export const sortParam = (sort: Sort): string | null => (sort ? `${sort.desc ? "-" : ""}${sort.key}` : null);

/** The next state when a header's sort button is pressed: ascending, then descending, then none. */
export function nextSort(current: Sort, key: string): Sort {
  if (!current || current.key !== key) return { key, desc: false };
  return current.desc ? null : { key, desc: true };
}

export const OPERATORS = ["eq", "neq", "gt", "gte", "lt", "lte", "contains", "in", "empty", "notempty"] as const;
export type Operator = (typeof OPERATORS)[number];
export type Filter = { id: string; key: string; op: Operator; value: string };

export const OPERATOR_LABELS: Record<Operator, string> = {
  eq: "is",
  neq: "is not",
  gt: "is greater than",
  gte: "is at least",
  lt: "is less than",
  lte: "is at most",
  contains: "contains",
  in: "is one of",
  empty: "is empty",
  notempty: "is not empty",
};

const TEXTUAL: FieldType[] = ["short_text", "long_text", "email", "phone", "url"];
const UNORDERED: FieldType[] = ["checkbox", "single_select", "person", "relation"];

/** The operators the API accepts for a field type (it refuses the others with a 422). */
export function operatorsFor(type: FieldType): Operator[] {
  return OPERATORS.filter((op) => {
    if (op === "contains") return TEXTUAL.includes(type);
    if (op === "gt" || op === "gte" || op === "lt" || op === "lte") return !UNORDERED.includes(type);
    return true;
  });
}

export const needsValue = (op: Operator) => op !== "empty" && op !== "notempty";

/** A filter that is complete enough to send (an operator that takes a value needs one). */
export const isComplete = (filter: Filter) => filter.key !== "" && (!needsValue(filter.op) || filter.value.trim() !== "");

/** `<full key>:<operator>[:<value>]`, the form the API takes (repeatable). */
export const filterParam = (filter: Filter): string => (needsValue(filter.op) ? `${filter.key}:${filter.op}:${filter.value.trim()}` : `${filter.key}:${filter.op}`);

export const filterParams = (filters: Filter[]): string[] => filters.filter(isComplete).map(filterParam);

/** Which fields a person can sort by (long text is not a useful order). */
export const sortable = (field: FieldDef) => field.type !== "long_text";
