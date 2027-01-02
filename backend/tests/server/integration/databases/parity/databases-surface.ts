type Result = Promise<DatabaseOutcome>;
type Who = { readonly key: string };
type DatabaseDetails = { name?: string; description?: string; team?: string };
type Page = { limit?: number; cursor?: string };
type Comment = { body: string };
type Role = { role: string };

/** An untrusted payload until a test decodes it with the operation's own schema. */
export type DatabaseOutcome = { ok: boolean; code: string | null; data: unknown };

/** A table by its database and key. */
export type TablePlace = readonly [database: string, table: string];
/** A field or a row by its database, its table and its own key or id. */
export type TableItemPlace = readonly [database: string, table: string, item: string];
/** A comment or a grant by its database and its own id. */
export type DatabaseItemPlace = readonly [database: string, item: string];

/** A value of a row or a field's default. */
export type Value = string | number | boolean | null;
/** What a row stores, by field key. */
export type RowData = Record<string, Value>;

/** A new field. */
export type FieldIn = {
  name: string;
  type: string;
  label?: string;
  required?: boolean;
  default?: Value;
  settings?: Record<string, unknown>;
};
/** A field's new values; `updatedAt` is the field's, as read. */
export type FieldChange = Partial<FieldIn> & {
  clearInvalid?: boolean;
  preview?: boolean;
  updatedAt?: number;
};
/** Which rows of a table to list. */
export type RowsIn = Page & {
  q?: string;
  sort?: string;
  filter?: string[];
  fields?: string[];
  archived?: boolean;
};
/** One of `agent`, `team`, `user` (us_… id; the CLI also takes an email) or `workspace` (the API sends this workspace id; the CLI sends `--workspace`, which looks the id up itself). */
export type GrantIn = Role & { agent?: string; team?: string; user?: string; workspace?: string };

/** Every Databases operation: who asks, what it is about, then what to send. Each interface takes the same inputs and gives the same answer. */
export type DatabasesSurface = {
  name: "api" | "cli";
  navigation: (who: Who, page?: Page & { databaseId?: string }) => Result;
  list: (who: Who, archived?: boolean) => Result;
  create: (who: Who, input: DatabaseDetails) => Result;
  get: (who: Who, id: string) => Result;
  update: (who: Who, id: string, input: Omit<DatabaseDetails, "team">) => Result;
  archive: (who: Who, id: string) => Result;
  provision: (who: Who, id: string) => Result;
  overview: (who: Who, id: string) => Result;
  usage: (who: Who, id: string, refresh?: boolean) => Result;
  tables: (who: Who, id: string) => Result;
  table: (who: Who, place: TablePlace) => Result;
  createTable: (
    who: Who,
    id: string,
    input: { key: string; label?: string; fields?: readonly FieldIn[] },
  ) => Result;
  /** `updatedAt` is the table's, as read; the API answers 428 without it and the CLI refuses before sending. */
  updateTable: (
    who: Who,
    place: TablePlace,
    change: { label: string; updatedAt?: number },
  ) => Result;
  archiveTable: (who: Who, place: TablePlace) => Result;
  fields: (who: Who, place: TablePlace, archived?: boolean) => Result;
  field: (who: Who, place: TableItemPlace) => Result;
  addField: (who: Who, place: TablePlace, input: FieldIn) => Result;
  updateField: (who: Who, place: TableItemPlace, change: FieldChange) => Result;
  archiveField: (who: Who, place: TableItemPlace) => Result;
  rows: (who: Who, place: TablePlace, input?: RowsIn) => Result;
  row: (who: Who, place: TableItemPlace) => Result;
  addRow: (who: Who, place: TablePlace, data: RowData) => Result;
  updateRow: (
    who: Who,
    place: TableItemPlace,
    change: { data: RowData; version: number },
  ) => Result;
  archiveRow: (who: Who, place: TableItemPlace) => Result;
  timeline: (who: Who, place: TableItemPlace, input?: Page & { filter?: string }) => Result;
  addComment: (who: Who, place: TableItemPlace, input: Comment) => Result;
  comment: (who: Who, place: DatabaseItemPlace) => Result;
  editComment: (who: Who, place: DatabaseItemPlace, input: Comment) => Result;
  removeComment: (who: Who, place: DatabaseItemPlace) => Result;
  grants: (who: Who, id: string) => Result;
  grant: (who: Who, id: string, input: GrantIn) => Result;
  updateGrant: (who: Who, place: DatabaseItemPlace, input: Role) => Result;
  revoke: (who: Who, place: DatabaseItemPlace) => Result;
  candidates: (who: Who, id: string) => Result;
};
