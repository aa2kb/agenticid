/** The browser's side of the Databases API: the console routes under /api/databases, acting as one agent (?agent=<slug>). */
import type {
  Candidates,
  Comment,
  Database,
  DatabaseRole,
  FieldDef,
  FieldInput,
  FieldPatch,
  FieldUpdateResult,
  Grant,
  GrantRole,
  Overview,
  Row,
  RowQuery,
  RowsPage,
  SubjectType,
  Table,
  Timeline,
  TimelineFilter,
  Usage,
} from "./types";

export class DatabaseError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** What each coded answer means to a person, and what to do about it. The server's own text covers every other code. */
const MESSAGES: Record<string, string> = {
  databases_unavailable: "Databases aren't available right now. Nothing was lost. Try again in a minute.",
  database_unavailable: "This database can't be reached right now. Try again in a minute.",
  database_not_ready: "This database's storage isn't ready yet. Use Check again, or try in a few seconds.",
  database_full: "This database is full (10 GiB). Remove rows you no longer need, or archive the database, to make room.",
  version_conflict: "Someone else changed this while you were editing. Load the latest to see their changes, then apply yours again.",
  version_required: "This change needs the latest version of the record, table or field. Reload it to get that, then make your change again.",
  schema_changed: "This table's fields changed since you opened it. Reload the table to see the current fields.",
  field_needs_default: "This field can't be required until it has a default value, because some rows are empty. Give it a default first.",
  table_in_use: "Another table points at this one with a relation field. Change or archive that field first.",
  last_owner: "A database needs at least one owner. Make someone else an owner before changing or removing this one.",
};

export const errorText = (error: unknown): string =>
  error instanceof DatabaseError ? (MESSAGES[error.code] ?? error.message) : error instanceof Error ? error.message : "Something went wrong.";

export const errorCode = (error: unknown): string | null => (error instanceof DatabaseError ? error.code : null);

/** The record, table or field changed under the person (409), or the change did not say which version it was made on (428). */
export const isStale = (error: unknown): boolean => {
  const code = errorCode(error);
  return code === "version_conflict" || code === "version_required";
};

type Query = Record<string, string | number | boolean | null | undefined | string[]>;

export function databasesUrl(agent: string, path: string, query: Query = {}): string {
  const params = new URLSearchParams({ agent });
  for (const [key, value] of Object.entries(query)) {
    if (value === null || value === undefined || value === "") continue;
    if (Array.isArray(value)) for (const item of value) params.append(key, item);
    else params.set(key, String(value));
  }
  return `/api/databases${path}?${params}`;
}

async function fail(response: Response): Promise<never> {
  let code = "error";
  let message = `Request failed (${response.status})`;
  try {
    const body = (await response.json()) as { error?: { code?: string; message?: string } };
    code = body.error?.code ?? code;
    message = body.error?.message ?? message;
  } catch {
    // Not JSON: keep the generic text.
  }
  throw new DatabaseError(response.status, code, message);
}

export async function request<T>(agent: string, path: string, init: { method?: string; body?: unknown; query?: Query; signal?: AbortSignal } = {}): Promise<T> {
  const response = await fetch(databasesUrl(agent, path, init.query), {
    method: init.method ?? "GET",
    credentials: "same-origin",
    headers: init.body === undefined ? undefined : { "content-type": "application/json" },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    signal: init.signal,
  });
  if (!response.ok) return fail(response);
  return (await response.json()) as T;
}

const id = encodeURIComponent;
const post = { method: "POST" } as const;

export const databaseApi = {
  list: (agent: string, signal?: AbortSignal) => request<{ databases: Database[] }>(agent, "", { signal }).then((r) => r.databases),
  create: (agent: string, body: { name: string; description?: string; teamId?: string }) =>
    request<{ database: Database }>(agent, "", { method: "POST", body }).then((r) => r.database),
  get: (agent: string, databaseId: string, signal?: AbortSignal) => request<{ database: Database }>(agent, `/${id(databaseId)}`, { signal }).then((r) => r.database),
  update: (agent: string, databaseId: string, body: { name?: string; description?: string }) =>
    request<{ database: Database }>(agent, `/${id(databaseId)}`, { method: "PATCH", body }).then((r) => r.database),
  archive: (agent: string, databaseId: string) => request<unknown>(agent, `/${id(databaseId)}/archive`, post),
  provision: (agent: string, databaseId: string) => request<{ database: Database }>(agent, `/${id(databaseId)}/provision`, post).then((r) => r.database),
  overview: (agent: string, databaseId: string, signal?: AbortSignal) => request<Overview>(agent, `/${id(databaseId)}/overview`, { signal }),
  usage: (agent: string, databaseId: string, refresh = false, signal?: AbortSignal) =>
    request<{ usage: Usage } | Usage>(agent, `/${id(databaseId)}/usage`, { query: { refresh: refresh ? "true" : null }, signal }).then((r) => ("usage" in r ? r.usage : r)),

  tables: (agent: string, databaseId: string, signal?: AbortSignal) => request<{ tables: Table[] }>(agent, `/${id(databaseId)}/tables`, { signal }).then((r) => r.tables),
  createTable: (agent: string, databaseId: string, body: { key: string; label?: string; fields?: FieldInput[] }) =>
    request<{ table: Table }>(agent, `/${id(databaseId)}/tables`, { method: "POST", body }).then((r) => r.table),
  updateTable: (agent: string, databaseId: string, table: string, body: { label: string; updatedAt: number }) =>
    request<{ table: Table }>(agent, `/${id(databaseId)}/tables/${id(table)}`, { method: "PATCH", body }).then((r) => r.table),
  archiveTable: (agent: string, databaseId: string, table: string) => request<unknown>(agent, `/${id(databaseId)}/tables/${id(table)}/archive`, post),

  addField: (agent: string, databaseId: string, table: string, body: FieldInput) =>
    request<{ field: FieldDef }>(agent, `/${id(databaseId)}/tables/${id(table)}/fields`, { method: "POST", body }).then((r) => r.field),
  updateField: (agent: string, databaseId: string, table: string, field: string, body: FieldPatch) =>
    request<FieldUpdateResult>(agent, `/${id(databaseId)}/tables/${id(table)}/fields/${id(field)}`, { method: "PATCH", body }),
  archiveField: (agent: string, databaseId: string, table: string, field: string) =>
    request<unknown>(agent, `/${id(databaseId)}/tables/${id(table)}/fields/${id(field)}/archive`, post),

  rows: (agent: string, databaseId: string, table: string, query: RowQuery, signal?: AbortSignal) =>
    request<RowsPage>(agent, `/${id(databaseId)}/tables/${id(table)}/rows`, {
      query: { limit: query.limit, cursor: query.cursor, q: query.q, sort: query.sort, filter: query.filter },
      signal,
    }),
  row: (agent: string, databaseId: string, table: string, row: string, signal?: AbortSignal) =>
    request<{ row: Row }>(agent, `/${id(databaseId)}/tables/${id(table)}/rows/${id(row)}`, { signal }),
  addRow: (agent: string, databaseId: string, table: string, data: Record<string, unknown>) =>
    request<{ row: Row }>(agent, `/${id(databaseId)}/tables/${id(table)}/rows`, { method: "POST", body: { data } }).then((r) => r.row),
  updateRow: (agent: string, databaseId: string, table: string, row: string, data: Record<string, unknown>, version: number) =>
    request<{ row: Row }>(agent, `/${id(databaseId)}/tables/${id(table)}/rows/${id(row)}`, { method: "PATCH", body: { data, version } }).then((r) => r.row),
  archiveRow: (agent: string, databaseId: string, table: string, row: string) =>
    request<unknown>(agent, `/${id(databaseId)}/tables/${id(table)}/rows/${id(row)}/archive`, post),

  /** One page of the timeline, oldest first. `cursor` is the previous page's `next`; null or missing starts at the beginning. */
  timeline: (agent: string, databaseId: string, table: string, row: string, filter: TimelineFilter, cursor?: string | null, signal?: AbortSignal) =>
    request<Timeline>(agent, `/${id(databaseId)}/tables/${id(table)}/rows/${id(row)}/timeline`, { query: { filter, limit: 100, cursor }, signal }),
  addComment: (agent: string, databaseId: string, table: string, row: string, body: string) =>
    request<{ comment: Comment }>(agent, `/${id(databaseId)}/tables/${id(table)}/rows/${id(row)}/comments`, { method: "POST", body: { body } }).then((r) => r.comment),
  editComment: (agent: string, databaseId: string, commentId: string, body: string) =>
    request<{ comment: Comment }>(agent, `/${id(databaseId)}/comments/${id(commentId)}`, { method: "PATCH", body: { body } }).then((r) => r.comment),
  removeComment: (agent: string, databaseId: string, commentId: string) => request<unknown>(agent, `/${id(databaseId)}/comments/${id(commentId)}`, { method: "DELETE" }),

  grants: (agent: string, databaseId: string) => request<{ grants: Grant[] }>(agent, `/${id(databaseId)}/grants`).then((r) => r.grants),
  candidates: (agent: string, databaseId: string) => request<Candidates>(agent, `/${id(databaseId)}/candidates`),
  grant: (agent: string, databaseId: string, subjectType: SubjectType, subjectId: string, role: GrantRole) =>
    request<{ grant: Grant }>(agent, `/${id(databaseId)}/grants`, { method: "POST", body: { subjectType, subjectId, role } }).then((r) => r.grant),
  updateGrant: (agent: string, databaseId: string, grantId: string, role: GrantRole) =>
    request<{ grant: Grant }>(agent, `/${id(databaseId)}/grants/${id(grantId)}`, { method: "PATCH", body: { role } }).then((r) => r.grant),
  revoke: (agent: string, databaseId: string, grantId: string) => request<unknown>(agent, `/${id(databaseId)}/grants/${id(grantId)}`, { method: "DELETE" }),
};

export const ROLE_LABELS: Record<DatabaseRole, string> = { viewer: "Viewer", commenter: "Commenter", editor: "Editor", owner: "Owner" };

const RANK: Record<DatabaseRole, number> = { viewer: 0, commenter: 1, editor: 2, owner: 3 };
/** Whether `role` reaches at least `needed` (viewer < commenter < editor < owner). */
export const atLeast = (role: DatabaseRole, needed: DatabaseRole) => RANK[role] >= RANK[needed];
