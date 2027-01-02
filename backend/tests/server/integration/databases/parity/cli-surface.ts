import { z } from "@hono/zod-openapi";

import { cliFlags } from "../../../../support/cli-flags";
import { cli } from "../../../../support/teams-world";
import type { DatabaseOutcome, DatabasesSurface, FieldChange, RowData } from "./databases-surface";

const databases = (who: { key: string }, ...words: string[]): Promise<DatabaseOutcome> =>
  cli(who, "databases", ...words);

/** One `--name value` for each value. */
const repeated = (name: string, values: readonly string[] = []): string[] =>
  values.flatMap((value) => [`--${name}`, value]);

/** `--set key=value` for each value: numbers and booleans as text, an empty value as `null`. */
const settingValues = (data: RowData): string[] =>
  repeated(
    "set",
    Object.entries(data).map(([key, value]) => `${key}=${String(value)}`),
  );

const fieldSettings = z.looseObject({
  options: z.array(z.object({ key: z.string(), label: z.string() })).default([]),
  table: z.string().optional(),
});

/** A field's settings as the flags the CLI offers (`--option`, `--table`) or, for everything else, `--settings-json`. */
function settingsFlags(settings: Record<string, unknown> = {}): string[] {
  const { options, table, ...rest } = fieldSettings.parse(settings);
  return [
    ...(Object.keys(rest).length > 0 ? ["--settings-json", JSON.stringify(rest)] : []),
    ...repeated(
      "option",
      options.map(({ key, label }) => `${key}:${label}`),
    ),
    ...cliFlags({ table }),
  ];
}

const fieldFlags = (input: FieldChange): string[] => [
  ...cliFlags({
    name: input.name,
    type: input.type,
    label: input.label,
    "clear-invalid": input.clearInvalid,
    preview: input.preview,
    "updated-at": input.updatedAt,
    required: input.required === true,
    optional: input.required === false,
    default: input.default === undefined ? undefined : String(input.default),
  }),
  ...settingsFlags(input.settings),
];

/** The operations as command lines of the real CLI. */
export const cliDatabases: DatabasesSurface = {
  name: "cli",
  navigation: (who, { databaseId: database, limit, cursor } = {}) =>
    databases(who, "navigation", ...cliFlags({ database, limit, cursor })),
  list: (who, archived) => databases(who, "list", ...cliFlags({ archived })),
  create: (who, input) => databases(who, "create", ...cliFlags(input)),
  get: (who, id) => databases(who, "get", id),
  update: (who, id, input) => databases(who, "update", id, ...cliFlags(input)),
  archive: (who, id) => databases(who, "archive", id),
  provision: (who, id) => databases(who, "provision", id),
  overview: (who, id) => databases(who, "overview", id),
  usage: (who, id, refresh) => databases(who, "usage", id, ...cliFlags({ refresh })),
  tables: (who, id) => databases(who, "tables", "list", id),
  table: (who, place) => databases(who, "tables", "get", ...place),
  createTable: (who, id, { key, label, fields }) => {
    const json = fields && JSON.stringify(fields);
    return databases(who, "tables", "create", id, ...cliFlags({ key, label, "fields-json": json }));
  },
  updateTable: (who, place, { label, updatedAt }) =>
    databases(who, "tables", "update", ...place, ...cliFlags({ label, "updated-at": updatedAt })),
  archiveTable: (who, place) => databases(who, "tables", "archive", ...place),
  fields: (who, place, archived) =>
    databases(who, "fields", "list", ...place, ...cliFlags({ archived })),
  field: (who, place) => databases(who, "fields", "get", ...place),
  addField: (who, place, input) => databases(who, "fields", "add", ...place, ...fieldFlags(input)),
  updateField: (who, place, change) =>
    databases(who, "fields", "update", ...place, ...fieldFlags(change)),
  archiveField: (who, place) => databases(who, "fields", "archive", ...place),
  rows: (who, place, { q: search, filter, fields, ...page } = {}) => {
    const flags = cliFlags({ ...page, search, fields: fields?.join(",") });
    return databases(who, "rows", "list", ...place, ...flags, ...repeated("filter", filter));
  },
  row: (who, place) => databases(who, "rows", "get", ...place),
  addRow: (who, place, data) =>
    databases(who, "rows", "add", ...place, "--data", JSON.stringify(data)),
  updateRow: (who, place, { data, version }) =>
    databases(who, "rows", "update", ...place, ...settingValues(data), ...cliFlags({ version })),
  archiveRow: (who, place) => databases(who, "rows", "archive", ...place),
  timeline: (who, place, input = {}) => databases(who, "timeline", ...place, ...cliFlags(input)),
  addComment: (who, place, input) =>
    databases(who, "comments", "add", ...place, ...cliFlags(input)),
  comment: (who, place) => databases(who, "comments", "get", ...place),
  editComment: (who, place, input) =>
    databases(who, "comments", "edit", ...place, ...cliFlags(input)),
  removeComment: (who, place) => databases(who, "comments", "remove", ...place),
  grants: (who, id) => databases(who, "grants", "list", id),
  grant: (who, id, { workspace, ...input }) =>
    databases(
      who,
      "grants",
      "grant",
      id,
      ...cliFlags({ ...input, workspace: workspace !== undefined }),
    ),
  updateGrant: (who, place, input) =>
    databases(who, "grants", "update", ...place, ...cliFlags(input)),
  revoke: (who, place) => databases(who, "grants", "revoke", ...place),
  candidates: (who, id) => databases(who, "candidates", id),
};
