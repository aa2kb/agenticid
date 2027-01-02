import { queryOf } from "../../../../support/query-of";
import { api } from "../../../../support/teams-world";
import type {
  DatabaseItemPlace,
  DatabasesSurface,
  GrantIn,
  RowsIn,
  TableItemPlace,
  TablePlace,
} from "./databases-surface";

const pathOf = (...parts: readonly string[]): string =>
  ["/v1/databases", ...parts.map((part) => encodeURIComponent(part))].join("/");
const tablePath = ([id, table]: TablePlace, ...more: string[]): string =>
  pathOf(id, "tables", table, ...more);
const fieldPath = ([id, table, key]: TableItemPlace, ...more: string[]): string =>
  pathOf(id, "tables", table, "fields", key, ...more);
const rowPath = ([id, table, row]: TableItemPlace, ...more: string[]): string =>
  pathOf(id, "tables", table, "rows", row, ...more);
const commentPath = ([id, comment]: DatabaseItemPlace): string => pathOf(id, "comments", comment);
const grantPath = ([id, grant]: DatabaseItemPlace): string => pathOf(id, "grants", grant);

function rowsQuery({ filter = [], fields, q: search, ...page }: RowsIn): string {
  const query = new URLSearchParams(queryOf({ ...page, q: search, fields: fields?.join(",") }));
  for (const condition of filter) query.append("filter", condition);
  return query.size > 0 ? `?${query.toString()}` : "";
}

function grantBody({ role, ...subject }: GrantIn): Record<string, string | undefined> {
  const entries: [string, string | undefined][] = Object.entries(subject);
  const [subjectType, subjectId] = entries.find(([, id]) => id !== undefined) ?? [];
  return { subjectType, subjectId, role };
}

/** The operations as HTTP calls with the agent's key. */
export const apiDatabases: DatabasesSurface = {
  name: "api",
  navigation: (who, page = {}) => api(who, "GET", `${pathOf("navigation")}${queryOf(page)}`),
  list: (who, archived) => api(who, "GET", `${pathOf()}${queryOf({ archived })}`),
  create: (who, { team: teamId, ...input }) => api(who, "POST", pathOf(), { ...input, teamId }),
  get: (who, id) => api(who, "GET", pathOf(id)),
  update: (who, id, input) => api(who, "PATCH", pathOf(id), input),
  archive: (who, id) => api(who, "POST", pathOf(id, "archive")),
  provision: (who, id) => api(who, "POST", pathOf(id, "provision")),
  overview: (who, id) => api(who, "GET", pathOf(id, "overview")),
  usage: (who, id, refresh) => api(who, "GET", `${pathOf(id, "usage")}${queryOf({ refresh })}`),
  tables: (who, id) => api(who, "GET", pathOf(id, "tables")),
  table: (who, place) => api(who, "GET", tablePath(place)),
  createTable: (who, id, input) => api(who, "POST", pathOf(id, "tables"), input),
  updateTable: (who, place, change) => api(who, "PATCH", tablePath(place), change),
  archiveTable: (who, place) => api(who, "POST", tablePath(place, "archive")),
  fields: (who, place, archived) =>
    api(who, "GET", `${tablePath(place, "fields")}${queryOf({ archived })}`),
  field: (who, place) => api(who, "GET", fieldPath(place)),
  addField: (who, place, input) => api(who, "POST", tablePath(place, "fields"), input),
  updateField: (who, place, change) => api(who, "PATCH", fieldPath(place), change),
  archiveField: (who, place) => api(who, "POST", fieldPath(place, "archive")),
  rows: (who, place, input = {}) =>
    api(who, "GET", `${tablePath(place, "rows")}${rowsQuery(input)}`),
  row: (who, place) => api(who, "GET", rowPath(place)),
  addRow: (who, place, data) => api(who, "POST", tablePath(place, "rows"), { data }),
  updateRow: (who, place, change) => api(who, "PATCH", rowPath(place), change),
  archiveRow: (who, place) => api(who, "POST", rowPath(place, "archive")),
  timeline: (who, place, input = {}) =>
    api(who, "GET", `${rowPath(place, "timeline")}${queryOf(input)}`),
  addComment: (who, place, input) => api(who, "POST", rowPath(place, "comments"), input),
  comment: (who, place) => api(who, "GET", commentPath(place)),
  editComment: (who, place, input) => api(who, "PATCH", commentPath(place), input),
  removeComment: (who, place) => api(who, "DELETE", commentPath(place)),
  grants: (who, id) => api(who, "GET", pathOf(id, "grants")),
  grant: (who, id, input) => api(who, "POST", pathOf(id, "grants"), grantBody(input)),
  updateGrant: (who, place, input) => api(who, "PATCH", grantPath(place), input),
  revoke: (who, place) => api(who, "DELETE", grantPath(place)),
  candidates: (who, id) => api(who, "GET", pathOf(id, "candidates")),
};
