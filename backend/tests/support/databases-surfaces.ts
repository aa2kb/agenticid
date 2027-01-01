/** Every Databases operation once per interface (HTTP API and CLI), with the same inputs and the same normalized answer. */
import { z } from "@hono/zod-openapi";

import { api, cli } from "./teams-world";

/** An untrusted payload until the parity test decodes the operation-specific schema. */
export type DatabaseOutcome = { ok: boolean; code: string | null; data: unknown };

type Result = Promise<DatabaseOutcome>;
type Who = { key: string };
type DatabaseDetails = { name?: string; description?: string; team?: string };
type Value = string | number | boolean | null;
export type FieldIn = {
  name: string;
  type: string;
  label?: string;
  required?: boolean;
  default?: Value;
  settings?: Record<string, unknown>;
};
export type RowsIn = {
  limit?: number;
  cursor?: string;
  q?: string;
  sort?: string;
  filter?: string[];
  fields?: string[];
  archived?: boolean;
};
export type FieldChange = Partial<FieldIn> & {
  clearInvalid?: boolean;
  preview?: boolean;
  updatedAt?: number;
};

export type DatabasesSurface = {
  name: "api" | "cli";
  navigation: (who: Who, databaseId?: string, limit?: number, cursor?: string) => Result;
  list: (who: Who, archived?: boolean) => Result;
  create: (who: Who, i: DatabaseDetails) => Result;
  get: (who: Who, id: string) => Result;
  update: (who: Who, id: string, i: Omit<DatabaseDetails, "team">) => Result;
  archive: (who: Who, id: string) => Result;
  provision: (who: Who, id: string) => Result;
  overview: (who: Who, id: string) => Result;
  usage: (who: Who, id: string, refresh?: boolean) => Result;
  tables: (who: Who, id: string) => Result;
  table: (who: Who, id: string, table: string) => Result;
  createTable: (
    who: Who,
    id: string,
    i: { key: string; label?: string; fields?: FieldIn[] },
  ) => Result;
  /** `updatedAt` is the table's, as read; the API answers 428 without it and the CLI refuses before sending. */
  updateTable: (who: Who, id: string, table: string, label: string, updatedAt?: number) => Result;
  archiveTable: (who: Who, id: string, table: string) => Result;
  fields: (who: Who, id: string, table: string, archived?: boolean) => Result;
  field: (who: Who, id: string, table: string, key: string) => Result;
  addField: (who: Who, id: string, table: string, i: FieldIn) => Result;
  updateField: (who: Who, id: string, table: string, key: string, i: FieldChange) => Result;
  archiveField: (who: Who, id: string, table: string, key: string) => Result;
  rows: (who: Who, id: string, table: string, i?: RowsIn) => Result;
  row: (who: Who, id: string, table: string, row: string) => Result;
  addRow: (who: Who, id: string, table: string, data: Record<string, Value>) => Result;
  updateRow: (
    who: Who,
    id: string,
    table: string,
    row: string,
    data: Record<string, Value>,
    version?: number,
  ) => Result;
  archiveRow: (who: Who, id: string, table: string, row: string) => Result;
  timeline: (
    who: Who,
    id: string,
    table: string,
    row: string,
    i?: { filter?: string; limit?: number; cursor?: string },
  ) => Result;
  addComment: (who: Who, id: string, table: string, row: string, body: string) => Result;
  comment: (who: Who, id: string, comment: string) => Result;
  editComment: (who: Who, id: string, comment: string, body: string) => Result;
  removeComment: (who: Who, id: string, comment: string) => Result;
  grants: (who: Who, id: string) => Result;
  /** One of `agent`, `team`, `user` (us_… id; the CLI also takes an email) or `workspace` (the API sends this workspace id; the CLI sends `--workspace`, which looks the id up itself). */
  grant: (
    who: Who,
    id: string,
    i: { agent?: string; team?: string; user?: string; workspace?: string; role: string },
  ) => Result;
  updateGrant: (who: Who, id: string, grant: string, role: string) => Result;
  revoke: (who: Who, id: string, grant: string) => Result;
  candidates: (who: Who, id: string) => Result;
};

/** Every operation of the surface, by name: the coverage test checks each one is implemented by both interfaces. */
export const SURFACE_METHODS = [
  "list",
  "navigation",
  "create",
  "get",
  "update",
  "archive",
  "provision",
  "overview",
  "usage",
  "tables",
  "table",
  "createTable",
  "updateTable",
  "archiveTable",
  "fields",
  "field",
  "addField",
  "updateField",
  "archiveField",
  "rows",
  "row",
  "addRow",
  "updateRow",
  "archiveRow",
  "timeline",
  "addComment",
  "comment",
  "editComment",
  "removeComment",
  "grants",
  "grant",
  "updateGrant",
  "revoke",
  "candidates",
] as const satisfies readonly (keyof DatabasesSurface)[];

const e = encodeURIComponent;
const qs = (o: Record<string, string | number | boolean | undefined>): string => {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== undefined) q.set(k, String(v));
  return q.size > 0 ? `?${q}` : "";
};
const clean = (o: Record<string, unknown>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
const on = (v: boolean | undefined): string | undefined => (v === true ? "true" : undefined);
const flags = (o: Record<string, string | number | boolean | undefined>): string[] =>
  Object.entries(o).flatMap(([k, v]) =>
    v === undefined || v === false ? [] : v === true ? [`--${k}`] : [`--${k}`, String(v)],
  );
const db = (id: string): string => `/v1/databases/${e(id)}`;
const tb = (id: string, t: string): string => `${db(id)}/tables/${e(t)}`;
const rw = (id: string, t: string, r: string): string => `${tb(id, t)}/rows/${e(r)}`;

export const apiDatabases: DatabasesSurface = {
  name: "api",
  navigation: (who, databaseId, limit, cursor) =>
    api(who, "GET", `/v1/databases/navigation${qs({ databaseId, limit, cursor })}`),
  list: (who, archived) => api(who, "GET", `/v1/databases${qs({ archived: on(archived) })}`),
  create: (who, i) =>
    api(
      who,
      "POST",
      "/v1/databases",
      clean({ name: i.name, description: i.description, teamId: i.team }),
    ),
  get: (who, id) => api(who, "GET", db(id)),
  update: (who, id, i) => api(who, "PATCH", db(id), clean(i)),
  archive: (who, id) => api(who, "POST", `${db(id)}/archive`),
  provision: (who, id) => api(who, "POST", `${db(id)}/provision`),
  overview: (who, id) => api(who, "GET", `${db(id)}/overview`),
  usage: (who, id, refresh) => api(who, "GET", `${db(id)}/usage${qs({ refresh: on(refresh) })}`),
  tables: (who, id) => api(who, "GET", `${db(id)}/tables`),
  table: (who, id, t) => api(who, "GET", tb(id, t)),
  createTable: (who, id, i) => api(who, "POST", `${db(id)}/tables`, clean(i)),
  updateTable: (who, id, t, label, updatedAt) =>
    api(who, "PATCH", tb(id, t), clean({ label, updatedAt })),
  archiveTable: (who, id, t) => api(who, "POST", `${tb(id, t)}/archive`),
  fields: (who, id, t, archived) =>
    api(who, "GET", `${tb(id, t)}/fields${qs({ archived: on(archived) })}`),
  field: (who, id, t, key) => api(who, "GET", `${tb(id, t)}/fields/${e(key)}`),
  addField: (who, id, t, i) => api(who, "POST", `${tb(id, t)}/fields`, clean(i)),
  updateField: (who, id, t, key, i) => api(who, "PATCH", `${tb(id, t)}/fields/${e(key)}`, clean(i)),
  archiveField: (who, id, t, key) => api(who, "POST", `${tb(id, t)}/fields/${e(key)}/archive`),
  rows: (who, id, t, i = {}) => {
    const q = new URLSearchParams();
    if (i.limit !== undefined) q.set("limit", String(i.limit));
    for (const key of ["cursor", "q", "sort"] as const) {
      const value = i[key];
      if (value !== undefined && value !== "") q.set(key, value);
    }
    for (const f of i.filter ?? []) q.append("filter", f);
    if (i.fields?.length) q.set("fields", i.fields.join(","));
    if (i.archived === true) q.set("archived", "true");
    return api(who, "GET", `${tb(id, t)}/rows${q.size > 0 ? `?${q}` : ""}`);
  },
  row: (who, id, t, r) => api(who, "GET", rw(id, t, r)),
  addRow: (who, id, t, data) => api(who, "POST", `${tb(id, t)}/rows`, { data }),
  updateRow: (who, id, t, r, data, version) =>
    api(who, "PATCH", rw(id, t, r), clean({ data, version })),
  archiveRow: (who, id, t, r) => api(who, "POST", `${rw(id, t, r)}/archive`),
  timeline: (who, id, t, r, i = {}) => api(who, "GET", `${rw(id, t, r)}/timeline${qs(i)}`),
  addComment: (who, id, t, r, body) => api(who, "POST", `${rw(id, t, r)}/comments`, { body }),
  comment: (who, id, c) => api(who, "GET", `${db(id)}/comments/${e(c)}`),
  editComment: (who, id, c, body) => api(who, "PATCH", `${db(id)}/comments/${e(c)}`, { body }),
  removeComment: (who, id, c) => api(who, "DELETE", `${db(id)}/comments/${e(c)}`),
  grants: (who, id) => api(who, "GET", `${db(id)}/grants`),
  grant: (who, id, i) =>
    api(
      who,
      "POST",
      `${db(id)}/grants`,
      i.agent
        ? { subjectType: "agent", subjectId: i.agent, role: i.role }
        : i.user
          ? { subjectType: "user", subjectId: i.user, role: i.role }
          : i.workspace
            ? { subjectType: "workspace", subjectId: i.workspace, role: i.role }
            : { subjectType: "team", subjectId: i.team, role: i.role },
    ),
  updateGrant: (who, id, g, role) => api(who, "PATCH", `${db(id)}/grants/${e(g)}`, { role }),
  revoke: (who, id, g) => api(who, "DELETE", `${db(id)}/grants/${e(g)}`),
  candidates: (who, id) => api(who, "GET", `${db(id)}/candidates`),
};

/** `--set key=value` for each value: numbers and booleans as text, an empty value as `null`. */
const sets = (data: Record<string, Value>): string[] =>
  Object.entries(data).flatMap(([k, v]) => ["--set", `${k}=${v === null ? "null" : String(v)}`]);
/** A field's settings as the flags the CLI offers (`--option`, `--table`) or, for everything else, `--settings-json`. */
const settingsFlags = (settings?: Record<string, unknown>): string[] => {
  if (settings === undefined) return [];
  const { options, table, ...rest } = z
    .looseObject({
      options: z.array(z.object({ key: z.string(), label: z.string() })).optional(),
      table: z.string().optional(),
    })
    .parse(settings);
  return [
    ...(Object.keys(rest).length > 0 ? ["--settings-json", JSON.stringify(rest)] : []),
    ...(options ?? []).flatMap((o) => ["--option", `${o.key}:${o.label}`]),
    ...flags({ table: table === "" ? undefined : table }),
  ];
};
const fieldFlags = (i: FieldChange): string[] => [
  ...flags({
    name: i.name,
    type: i.type,
    label: i.label,
    "clear-invalid": i.clearInvalid,
    preview: i.preview,
    "updated-at": i.updatedAt,
  }),
  ...(i.required === undefined ? [] : [i.required ? "--required" : "--optional"]),
  ...(i.default === undefined
    ? []
    : ["--default", i.default === null ? "null" : String(i.default)]),
  ...settingsFlags(i.settings),
];

export const cliDatabases: DatabasesSurface = {
  name: "cli",
  navigation: (who, database, limit, cursor) =>
    cli(who, "databases", "navigation", ...flags({ database, limit, cursor })),
  list: (who, archived) => cli(who, "databases", "list", ...flags({ archived })),
  create: (who, i) =>
    cli(
      who,
      "databases",
      "create",
      ...flags({ name: i.name, description: i.description, team: i.team }),
    ),
  get: (who, id) => cli(who, "databases", "get", id),
  update: (who, id, i) => cli(who, "databases", "update", id, ...flags(i)),
  archive: (who, id) => cli(who, "databases", "archive", id),
  provision: (who, id) => cli(who, "databases", "provision", id),
  overview: (who, id) => cli(who, "databases", "overview", id),
  usage: (who, id, refresh) => cli(who, "databases", "usage", id, ...flags({ refresh })),
  tables: (who, id) => cli(who, "databases", "tables", "list", id),
  table: (who, id, t) => cli(who, "databases", "tables", "get", id, t),
  createTable: (who, id, i) =>
    cli(
      who,
      "databases",
      "tables",
      "create",
      id,
      ...flags({ key: i.key, label: i.label }),
      ...(i.fields ? ["--fields-json", JSON.stringify(i.fields)] : []),
    ),
  updateTable: (who, id, t, label, updatedAt) =>
    cli(who, "databases", "tables", "update", id, t, ...flags({ label, "updated-at": updatedAt })),
  archiveTable: (who, id, t) => cli(who, "databases", "tables", "archive", id, t),
  fields: (who, id, t, archived) =>
    cli(who, "databases", "fields", "list", id, t, ...flags({ archived })),
  field: (who, id, t, key) => cli(who, "databases", "fields", "get", id, t, key),
  addField: (who, id, t, i) => cli(who, "databases", "fields", "add", id, t, ...fieldFlags(i)),
  updateField: (who, id, t, key, i) =>
    cli(who, "databases", "fields", "update", id, t, key, ...fieldFlags(i)),
  archiveField: (who, id, t, key) => cli(who, "databases", "fields", "archive", id, t, key),
  rows: (who, id, t, i = {}) =>
    cli(
      who,
      "databases",
      "rows",
      "list",
      id,
      t,
      ...flags({
        limit: i.limit,
        cursor: i.cursor,
        search: i.q,
        sort: i.sort,
        archived: i.archived,
      }),
      ...(i.filter ?? []).flatMap((f) => ["--filter", f]),
      ...(i.fields?.length ? ["--fields", i.fields.join(",")] : []),
    ),
  row: (who, id, t, r) => cli(who, "databases", "rows", "get", id, t, r),
  addRow: (who, id, t, data) =>
    cli(who, "databases", "rows", "add", id, t, "--data", JSON.stringify(data)),
  updateRow: (who, id, t, r, data, version) =>
    cli(who, "databases", "rows", "update", id, t, r, ...sets(data), ...flags({ version })),
  archiveRow: (who, id, t, r) => cli(who, "databases", "rows", "archive", id, t, r),
  timeline: (who, id, t, r, i = {}) => cli(who, "databases", "timeline", id, t, r, ...flags(i)),
  addComment: (who, id, t, r, body) =>
    cli(who, "databases", "comments", "add", id, t, r, ...flags({ body })),
  comment: (who, id, c) => cli(who, "databases", "comments", "get", id, c),
  editComment: (who, id, c, body) =>
    cli(who, "databases", "comments", "edit", id, c, ...flags({ body })),
  removeComment: (who, id, c) => cli(who, "databases", "comments", "remove", id, c),
  grants: (who, id) => cli(who, "databases", "grants", "list", id),
  grant: (who, id, i) =>
    cli(
      who,
      "databases",
      "grants",
      "grant",
      id,
      ...flags({
        agent: i.agent,
        team: i.team,
        user: i.user,
        workspace: i.workspace ? true : undefined,
        role: i.role,
      }),
    ),
  updateGrant: (who, id, g, role) =>
    cli(who, "databases", "grants", "update", id, g, ...flags({ role })),
  revoke: (who, id, g) => cli(who, "databases", "grants", "revoke", id, g),
  candidates: (who, id) => cli(who, "databases", "candidates", id),
};

export const databasesSurfaces = [apiDatabases, cliDatabases];
