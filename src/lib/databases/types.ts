/** The Databases API's shapes as the console reads them (src/server/databases/schemas.ts is the contract). */
import type { FieldDef, FieldType, Settings, Shown } from "./fields";

export type { FieldDef, FieldType, Settings, Shown };

export type DatabaseRole = "viewer" | "commenter" | "editor" | "owner";
export type Storage = "ready" | "provisioning" | "failed";

export type Usage = {
  usedBytes: number | null;
  limitBytes: number;
  availableBytes: number | null;
  measuredAt: number | null;
  state: "measured" | "stale" | "unavailable";
  ratio: number | null;
};

export type Database = {
  id: string;
  name: string;
  description: string;
  status: "active" | "archived";
  scope: { type: "personal" | "team"; teamId: string | null; teamName: string | null };
  role: DatabaseRole;
  creator: { id: string; name: string };
  storage: Storage;
  usage: Usage;
  createdAt: number;
  updatedAt: number;
};

/** A field as the API presents it: always with `updatedAt` (ms), which a schema edit sends back so a stale edit is refused. */
export type ApiField = FieldDef & { updatedAt: number };

/** A table as the API presents it. `updatedAt` (ms) goes back with a label change. */
export type Table = { key: string; label: string; position: number; archived: boolean; updatedAt: number; fields: ApiField[] };

export type Overview = {
  tables: { key: string; label: string; fields: number; rows: number }[];
  totals: { tables: number; rows: number };
};

export type Row = {
  id: string;
  version: number;
  createdAt: number;
  updatedAt: number;
  createdBy: string;
  updatedBy: string;
  archivedAt: number | null;
  data: Record<string, Shown>;
};

export type RowsPage = { rows: Row[]; next: string | null; total: number | null; labels: Record<string, Record<string, string>> };

export type RowQuery = { limit?: number; cursor?: string | null; q?: string; sort?: string | null; filter?: string[] };

export type Impact = { rows: number; invalid: number; rewrites: number; samples: { id: string; value: Shown; message: string }[] };
export type FieldUpdateResult = { field: ApiField; impact: Impact; applied: boolean };

export type FieldInput = { name: string; type: FieldType; label?: string; required?: boolean; default?: Shown; settings?: Settings };
export type FieldPatch = {
  name?: string;
  type?: FieldType;
  label?: string;
  required?: boolean;
  default?: Shown;
  settings?: Settings;
  clearInvalid?: boolean;
  preview?: boolean;
  /** The field's `updatedAt` as the person read it. Required by the server unless `preview` is true. */
  updatedAt?: number;
};

export type Comment = { id: string; tableKey: string; rowId: string; author: string; body: string; createdAt: number; editedAt: number | null };

export type TimelineEntry =
  | { id: string; kind: "comment"; author: string; body: string; createdAt: number; editedAt: number | null }
  | { id: string; kind: "activity"; action: string; actor: string; createdAt: number; changes: unknown[] };

export type TimelineFilter = "all" | "comments" | "activity";
export type Timeline = { entries: TimelineEntry[]; counts: { all: number; comments: number; activity: number }; next: string | null };

export type GrantRole = DatabaseRole;
/** Who a grant is for: an agent, a team (All Agents is one), a person of the workspace (`user`, id us_…) or the whole workspace. */
export type SubjectType = "agent" | "team" | "user" | "workspace";
export type Grant = {
  id: string;
  subject: { type: SubjectType; id: string; name: string; email?: string; kind?: "custom" | "all_agents"; archived?: boolean };
  role: GrantRole;
  createdAt: number;
  updatedAt: number;
};
export type Candidates = {
  agents: { id: string; name: string; slug: string }[];
  teams: { id: string; name: string; kind: "custom" | "all_agents"; label: string }[];
  /** Members of the workspace who have signed in to AgenticID. */
  people: { id: string; name: string; email: string }[];
  workspace: { id: string; name: string };
};

/** Where the person is: a database (table null: its overview), a table, and maybe one open row. */
export type Place = { database: string | null; table: string | null; row: string | null };
