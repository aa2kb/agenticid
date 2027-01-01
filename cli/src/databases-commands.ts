/**
 * The commands for Databases: databases, tables, fields, rows, the row timeline and comments, sharing. Each one is one
 * API call (or a name lookup before it) and takes every option of it; the matrix is.
 * Row data, filters, sorting and `--fields` use full keys (`contact_email__email`); a field is created from a bare
 * name and a type, given separately.
 */
import {
  checkBareName,
  FIELD_TYPES,
  parseFullName,
} from "../../backend/lib/shared/databases/fields";
import { agentId, bool, enc, list, need, num, query, show, str } from "./helpers";
import type { Json } from "./helpers";
import { clip, table } from "./render";
import { teamId } from "./teams-commands";
import { CliError, EXIT } from "./types";
import type { Command, Context, Flag } from "./types";

const PAGE: Flag[] = [
  { name: "limit", type: "number", description: "How many (default 50, at most 200)" },
  { name: "cursor", type: "string", description: "The `next` value of the previous page" },
];

const DB_ARG = {
  name: "database",
  description: "Database id (dbs_…, see `databases list`)",
  required: true,
};
const TABLE_ARG = { name: "table", description: "Table key, like `orders`", required: true };
const FIELD_ARG = {
  name: "field",
  description: "Full field key, like `contact_email__email`",
  required: true,
};
const ROW_ARG = {
  name: "row",
  description: "Row id (rec_…, see `databases rows list`)",
  required: true,
};

const more = (answer: Json) => (answer.next ? `More: --cursor ${answer.next}\n` : "");
const lines = (rows: string[][], head: string[], empty: string) =>
  rows.length > 0 ? table(rows, head) : `${empty}\n`;
const iso = (ms: number | null) =>
  ms === null
    ? ""
    : new Date(ms)
        .toISOString()
        .replace("T", " ")
        .replace(/:\d\d\.\d+Z$/, "Z");
const clean = (o: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
const usage = (message: string) => new CliError("usage", message, EXIT.usage);

/**
 * A required number from the line (`--version`, `--updated-at`), checked before anything is sent. An update that does not
 * say which version it read could replace a newer edit, so the CLI never sends one without it.
 */
function needNumber(c: Context, name: string, message: string): number {
  const value = num(c, name);
  if (value === undefined) throw usage(`--${name} is required: ${message}`);
  return value;
}

/** The path of a database, from its id. */
const db = (c: Context) => `/v1/databases/${enc(c, 0)}`;
const tablePath = (c: Context) => `${db(c)}/tables/${enc(c, 1)}`;
const fieldPath = (c: Context) => `${tablePath(c)}/fields/${enc(c, 2)}`;
const rowPath = (c: Context) => `${tablePath(c)}/rows/${enc(c, 2)}`;

/** A flag that may be given, given as --no-x, or left out. */
const maybe = (c: Context, name: string): boolean | undefined => {
  const v = c.parsed.flags[name];
  return typeof v === "boolean" ? v : undefined;
};
const given = (c: Context, name: string) => c.parsed.flags[name] !== undefined;
const repeated = (c: Context, name: string) => (c.parsed.flags[name] as string[] | undefined) ?? [];

/**
 * Refuses a bare name that holds `__` before anything is sent, with the server's own words (the same code and text
 * the API answers), so a user who typed the full key gets the same answer from either interface.
 */
function bare(name: string | undefined, what: "name" | "table key", prefix: string, code: string) {
  if (name === undefined) return;
  const check = checkBareName(name, what);
  if (!check.ok && name.includes("__")) {
    throw new CliError(code, `${prefix}: ${check.message}`, EXIT.refused);
  }
}

/** A value from the command line for a field named by its full key: whole numbers and true/false by the key's type. */
function valueFor(key: string, text: string): unknown {
  if (text === "null") return null;
  const type = parseFullName(key)?.type;
  if (type === "integer" && /^-?\d+$/.test(text.trim())) return Number(text);
  if (type === "checkbox" && (text === "true" || text === "false")) return text === "true";
  return text;
}

/** `--data '{"units__integer":12}'` and `--set units__integer=12`, merged (--set wins). */
function rowData(c: Context): Record<string, unknown> {
  let data: Record<string, unknown> = {};
  const raw = str(c, "data");
  if (raw !== undefined) {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("not an object");
      }
      data = parsed as Record<string, unknown>;
    } catch {
      throw usage(
        "--data must be a JSON object keyed by full field keys, like '{\"units__integer\": 12}'",
      );
    }
  }
  for (const pair of repeated(c, "set")) {
    const at = pair.indexOf("=");
    if (at < 1) throw usage(`--set needs <full key>=<value>, got "${pair}"`);
    const key = pair.slice(0, at).trim();
    data[key] = valueFor(key, pair.slice(at + 1));
  }
  return data;
}

const DATA_FLAGS: Flag[] = [
  {
    name: "data",
    type: "string",
    description: "The row as a JSON object with full field keys, like '{\"units__integer\": 12}'",
  },
  {
    name: "set",
    type: "repeat",
    description:
      "One value, <full key>=<value> (repeat the flag). Whole numbers and true/false follow the key's type; `null` empties the field",
  },
];

/** `--option key:label` and `--table` into the field's settings, on top of `--settings-json`. */
function settingsOf(c: Context): Record<string, unknown> | undefined {
  let settings: Record<string, unknown> | undefined;
  const raw = str(c, "settings-json");
  if (raw !== undefined) {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("not an object");
      }
      settings = parsed as Record<string, unknown>;
    } catch {
      throw usage("--settings-json must be a JSON object, like '{\"maxLength\": 100}'");
    }
  }
  const options = repeated(c, "option");
  if (options.length > 0) {
    settings = {
      ...settings,
      options: options.map((o) => {
        const at = o.indexOf(":");
        if (at < 1) throw usage(`--option needs <key>:<label>, got "${o}"`);
        return { key: o.slice(0, at).trim(), label: o.slice(at + 1).trim() };
      }),
    };
  }
  if (str(c, "table") !== undefined) settings = { ...settings, table: str(c, "table") };
  return settings;
}

const SETTINGS_FLAGS: Flag[] = [
  {
    name: "settings-json",
    type: "string",
    description:
      "Settings as JSON: maxLength; min, max; precision, scale; options; table. Like '{\"maxLength\": 100}'",
  },
  {
    name: "option",
    type: "repeat",
    description: "A choice of a single_select field, <key>:<label> (repeat the flag)",
  },
  { name: "table", type: "string", description: "For a relation field: the table it points at" },
];

/** A default value for a field of `type`, from the command line. */
function defaultFor(type: string, text: string): unknown {
  if (text === "null") return null;
  if (type === "integer" && /^-?\d+$/.test(text.trim())) return Number(text);
  if (type === "checkbox" && (text === "true" || text === "false")) return text === "true";
  return text;
}

/** `--field name:type[:required]` into the table's first fields. */
function initialFields(c: Context): Json[] | undefined {
  const raw = str(c, "fields-json");
  const specs = repeated(c, "field");
  if (raw !== undefined && specs.length > 0) throw usage("Give --fields-json or --field, not both");
  if (raw !== undefined) {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed)) throw new Error("not a list");
      for (const f of parsed) bare(f?.name, "name", "name", "invalid_field");
      return parsed;
    } catch (error) {
      if (error instanceof CliError) throw error;
      throw usage(
        '--fields-json must be a JSON list of fields, like \'[{"name":"customer","type":"short_text"}]\'',
      );
    }
  }
  if (specs.length === 0) return undefined;
  return specs.map((spec) => {
    const [name, type, flag, ...extra] = spec.split(":");
    if (!name || !type || extra.length > 0 || (flag !== undefined && flag !== "required")) {
      throw usage(`--field needs <name>:<type>[:required], got "${spec}"`);
    }
    bare(name, "name", "name", "invalid_field");
    return clean({ name, type, required: flag === "required" ? true : undefined });
  });
}

// ---- how things look to a person ----

const scopeOf = (d: Json) =>
  d.scope.type === "team" ? `team ${d.scope.teamName ?? ""}`.trim() : "personal";
const dbRow = (d: Json) => [d.id, d.name, scopeOf(d), d.role, d.storage, d.status];
const DB_HEAD = ["ID", "NAME", "SCOPE", "YOUR ROLE", "STORAGE", "STATUS"];
const bytes = (n: number | null) =>
  n === null
    ? "unknown"
    : n < 1024
      ? `${n} B`
      : n < 1_048_576
        ? `${(n / 1024).toFixed(1)} KiB`
        : n < 1_073_741_824
          ? `${(n / 1_048_576).toFixed(1)} MiB`
          : `${(n / 1_073_741_824).toFixed(2)} GiB`;
const usageLine = (u: Json) =>
  `${bytes(u.usedBytes)} of ${bytes(u.limitBytes)} (${u.state}${u.measuredAt ? `, measured ${iso(u.measuredAt)}` : ""})`;
const dbLines = (d: Json) =>
  `${d.name}\nId       ${d.id}\nStatus   ${d.status}\nScope    ${scopeOf(d)}\nYour role ${d.role}\nCreator  ${d.creator.name}\nStorage  ${d.storage}\nUsage    ${usageLine(d.usage)}\n${d.description ? `\n${d.description}\n` : ""}`;

/** `updatedAt` is what `tables update` and `fields update` take as `--updated-at`, so it is shown as the number to copy. */
const stamp = (ms: number | undefined) => (ms === undefined ? "" : String(ms));
const fieldRow = (f: Json) => [
  f.key,
  f.type,
  f.label,
  f.required ? "yes" : "",
  f.default === null ? "" : String(f.default),
  stamp(f.updatedAt),
  f.archived ? "archived" : "",
];
const FIELD_HEAD = ["KEY", "TYPE", "LABEL", "REQUIRED", "DEFAULT", "UPDATED-AT", ""];
const fieldLines = (f: Json) =>
  `${f.key}\nName     ${f.name}\nType     ${f.type}\nLabel    ${f.label}\nRequired ${f.required ? "yes" : "no"}\nDefault  ${f.default === null ? "none" : f.default}\nSettings ${JSON.stringify(f.settings)}\nUpdated-at ${stamp(f.updatedAt)}${f.archived ? "\nArchived yes" : ""}\n`;
const tableRow = (t: Json) => [
  t.key,
  t.label,
  String(t.fields.filter((f: Json) => !f.archived).length),
  stamp(t.updatedAt),
  t.archived ? "archived" : "",
];
const TABLE_HEAD = ["KEY", "LABEL", "FIELDS", "UPDATED-AT", ""];
const tableLines = (t: Json) =>
  `${t.label} (${t.key})${t.archived ? " archived" : ""}\nUpdated-at ${stamp(t.updatedAt)}\n${table(t.fields.map(fieldRow), FIELD_HEAD)}`;

const cell = (v: unknown) => (v === null || v === undefined ? "" : clip(String(v), 30));
function rowsTable(rows: Json[]): string {
  if (rows.length === 0) return "No rows\n";
  const keys = [...new Set(rows.flatMap((r) => Object.keys(r.data)))];
  return table(
    rows.map((r) => [r.id, String(r.version), ...keys.map((k) => cell(r.data[k]))]),
    ["ID", "VER", ...keys],
  );
}
const rowLines = (r: Json) =>
  `${r.id}  (version ${r.version}${r.archivedAt ? ", archived" : ""})\n${Object.entries(r.data)
    .map(([k, v]) => `${k.padEnd(30)}${v === null ? "" : String(v)}`)
    .join("\n")}\n`;

const entryRow = (e: Json) =>
  e.kind === "comment"
    ? [
        e.id,
        iso(e.createdAt),
        "comment",
        e.author,
        clip(e.body, 70) + (e.editedAt ? " (edited)" : ""),
      ]
    : [
        e.id,
        iso(e.createdAt),
        "activity",
        e.actor,
        `${e.action}${e.changes.length > 0 ? ` ${clip(JSON.stringify(e.changes), 60)}` : ""}`,
      ];
/** A grant's subject as text: a person shows name and email, a workspace shows its name and "all agents and members". */
const subjectText = (s: Json) =>
  s.type === "user"
    ? `${s.name}${s.email ? ` <${s.email}>` : ""}`
    : s.type === "workspace"
      ? `${s.name} (every agent and every member)`
      : s.name + (s.archived ? " (archived)" : "");
const grantRow = (g: Json) => [
  g.id,
  g.subject.type === "user" ? "person" : g.subject.type,
  subjectText(g.subject),
  g.role,
];
const GRANT_HEAD = ["ID", "TYPE", "SUBJECT", "ROLE"];
const ROLES = "viewer, commenter, editor or owner";

/** A person by id (us_…) or by email, looked up among the people the database can be shared with. */
async function personId(c: Context, ref: string): Promise<string> {
  if (!ref.includes("@")) return ref;
  const { people } = (await c.call("GET", `${db(c)}/candidates`)) as Json;
  const found = people.find(
    (p: Json) => String(p.email).toLowerCase() === ref.trim().toLowerCase(),
  );
  if (!found) {
    throw new CliError(
      "not_found",
      `No person "${ref}" to share with. People must be members of this workspace who have signed in to AgenticID (see \`databases candidates\`)`,
      EXIT.refused,
    );
  }
  return found.id;
}

/** Pages of rows, as many as `--all` asks for. */
async function rowsAnswer(c: Context): Promise<Json> {
  const base = (cursor: string | undefined) => {
    const q = new URLSearchParams();
    const set = (k: string, v: string | number | undefined) =>
      v !== undefined && v !== "" && q.set(k, String(v));
    set("limit", num(c, "limit"));
    set("cursor", cursor);
    set("q", str(c, "search"));
    set("sort", str(c, "sort"));
    for (const f of repeated(c, "filter")) q.append("filter", f);
    const fields = list(c, "fields");
    if (fields.length > 0) q.set("fields", fields.join(","));
    if (bool(c, "archived")) q.set("archived", "true");
    const s = q.toString();
    return `${tablePath(c)}/rows${s ? `?${s}` : ""}`;
  };
  const first = (await c.call("GET", base(str(c, "cursor")))) as Json;
  if (!bool(c, "all")) return first;
  const rows = [...first.rows];
  const labels: Record<string, Record<string, string>> = { ...first.labels };
  let next: string | null = first.next;
  for (let pages = 1; next && pages < 10_000; pages++) {
    const page = (await c.call("GET", base(next))) as Json;
    rows.push(...page.rows);
    for (const [k, v] of Object.entries(page.labels ?? {})) {
      labels[k] = { ...labels[k], ...(v as Record<string, string>) };
    }
    next = page.next;
  }
  return { rows, next: null, total: first.total, labels };
}

const FILTER_HELP =
  "Keep rows matching <full key>:<operator>[:<value>] (repeat the flag). Operators: eq, neq, gt, gte, lt, lte, contains, in (values separated by commas), empty, notempty";

export const databasesCommands: Command[] = [
  // ---- databases ----
  {
    path: ["databases", "list"],
    summary: "List the databases you can open, with your role on each",
    example: "agenticid databases list",
    positionals: [],
    flags: [{ name: "archived", type: "boolean", description: "List archived databases instead" }],
    auth: true,
    run: async (c) => {
      const answer = (await c.call(
        "GET",
        `/v1/databases${query({ archived: bool(c, "archived") ? "true" : undefined })}`,
      )) as Json;
      show(c, answer, () => lines(answer.databases.map(dbRow), DB_HEAD, "No databases"));
    },
  },
  {
    path: ["databases", "navigation"],
    summary: "List active table keys and labels across visible databases",
    example: "agenticid databases navigation --limit 25",
    positionals: [],
    flags: [
      {
        name: "database",
        type: "string",
        description: "Retry one database by id, without a cursor",
      },
      {
        name: "limit",
        type: "number",
        description: "Databases per page (default 25, at most 100)",
      },
      PAGE[1]!,
    ],
    auth: true,
    run: async (c) => {
      const params = query({
        databaseId: str(c, "database"),
        limit: num(c, "limit"),
        cursor: str(c, "cursor"),
      });
      const answer = (await c.call("GET", `/v1/databases/navigation${params}`)) as Json;
      show(
        c,
        answer,
        () =>
          lines(
            answer.databases.flatMap((d: Json) =>
              d.tables.length > 0
                ? d.tables.map((t: Json) => [d.id, d.state, t.key, t.label])
                : [[d.id, d.state, "", ""]],
            ),
            ["Database", "State", "Table", "Label"],
            "No databases",
          ) + more(answer),
      );
    },
  },
  {
    path: ["databases", "create"],
    summary: "Create a database; you are its first Owner",
    example: 'agenticid databases create --name "Orders" --description "Customer orders"',
    positionals: [],
    flags: [
      { name: "name", type: "string", description: "The database's name (up to 80 characters)" },
      { name: "description", type: "string", description: "What it is for (up to 500 characters)" },
      {
        name: "team",
        type: "string",
        description:
          "Make it a team database: team id (tm_…) or exact name. The team gets the Editor role. Default: personal, private to you",
      },
    ],
    auth: true,
    run: async (c) => {
      const team = str(c, "team");
      const body = clean({
        name: need(c, "name"),
        description: str(c, "description"),
        teamId: team === undefined ? undefined : await teamId(c, team),
      });
      const answer = (await c.call("POST", "/v1/databases", body)) as Json;
      show(
        c,
        answer,
        () =>
          `Created ${answer.database.name} (${answer.database.id}), storage ${answer.database.storage}\n`,
      );
    },
  },
  {
    path: ["databases", "get"],
    summary: "Show one database: your role, storage state and usage",
    example: "agenticid databases get dbs_abc123",
    positionals: [DB_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("GET", db(c))) as Json;
      show(c, answer, () => dbLines(answer.database));
    },
  },
  {
    path: ["databases", "update"],
    summary: "Rename a database or change its description (Owner)",
    example: 'agenticid databases update dbs_abc123 --name "Customer orders"',
    positionals: [DB_ARG],
    flags: [
      { name: "name", type: "string", description: "The new name" },
      { name: "description", type: "string", description: "The new description" },
    ],
    auth: true,
    run: async (c) => {
      const answer = (await c.call(
        "PATCH",
        db(c),
        clean({ name: str(c, "name"), description: str(c, "description") }),
      )) as Json;
      show(c, answer, () => dbLines(answer.database));
    },
  },
  {
    path: ["databases", "archive"],
    summary: "Archive a database (Owner): it leaves the default list and stops accepting changes",
    example: "agenticid databases archive dbs_abc123",
    positionals: [DB_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("POST", `${db(c)}/archive`)) as Json;
      show(c, answer, () => `Archived ${answer.database.name} (${answer.database.id})\n`);
    },
  },
  {
    path: ["databases", "provision"],
    summary:
      "Create the database's own storage again when it did not finish (Owner); safe to repeat",
    example: "agenticid databases provision dbs_abc123",
    positionals: [DB_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("POST", `${db(c)}/provision`)) as Json;
      show(c, answer, () => `${answer.database.name} storage: ${answer.database.storage}\n`);
    },
  },
  {
    path: ["databases", "overview"],
    summary: "Show every table with its number of fields and rows",
    example: "agenticid databases overview dbs_abc123",
    positionals: [DB_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("GET", `${db(c)}/overview`)) as Json;
      show(
        c,
        answer,
        () =>
          `${lines(
            answer.tables.map((t: Json) => [t.key, t.label, String(t.fields), String(t.rows)]),
            ["KEY", "LABEL", "FIELDS", "ROWS"],
            "No tables",
          )}Total ${answer.totals.tables} tables, ${answer.totals.rows} rows\n`,
      );
    },
  },
  {
    path: ["databases", "usage"],
    summary: "Show how much of the database's 10 GiB it uses",
    example: "agenticid databases usage dbs_abc123 --refresh",
    positionals: [DB_ARG],
    flags: [
      {
        name: "refresh",
        type: "boolean",
        description: "Measure again now instead of using a measurement less than a minute old",
      },
    ],
    auth: true,
    run: async (c) => {
      const answer = (await c.call(
        "GET",
        `${db(c)}/usage${query({ refresh: bool(c, "refresh") ? "true" : undefined })}`,
      )) as Json;
      show(c, answer, () => `${usageLine(answer.usage)}\n`);
    },
  },

  // ---- tables ----
  {
    path: ["databases", "tables", "list"],
    summary: "List a database's tables with their fields",
    example: "agenticid databases tables list dbs_abc123",
    positionals: [DB_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("GET", `${db(c)}/tables`)) as Json;
      show(c, answer, () => lines(answer.tables.map(tableRow), TABLE_HEAD, "No tables"));
    },
  },
  {
    path: ["databases", "tables", "get"],
    summary: "Show one table with its fields",
    example: "agenticid databases tables get dbs_abc123 orders",
    positionals: [DB_ARG, TABLE_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("GET", tablePath(c))) as Json;
      show(c, answer, () => tableLines(answer.table));
    },
  },
  {
    path: ["databases", "tables", "create"],
    summary: "Create a table, with its first fields if you like (Owner)",
    example:
      "agenticid databases tables create dbs_abc123 --key orders --label Orders --field customer:short_text:required --field units:integer",
    positionals: [DB_ARG],
    flags: [
      {
        name: "key",
        type: "string",
        description:
          "The table's name: lower case letters, digits and single underscores, never `__`",
      },
      {
        name: "label",
        type: "string",
        description: "What the console shows (default: made from the key)",
      },
      {
        name: "field",
        type: "repeat",
        description: `A first field, <name>:<type>[:required] (repeat the flag). Types: ${FIELD_TYPES.join(", ")}. For choices or relations use --fields-json`,
      },
      {
        name: "fields-json",
        type: "string",
        description:
          'The first fields as a JSON list, like \'[{"name":"status","type":"single_select","settings":{"options":[{"key":"new","label":"New"}]}}]\'',
      },
    ],
    auth: true,
    run: async (c) => {
      const key = need(c, "key");
      bare(key, "table key", "key", "invalid_table");
      const answer = (await c.call(
        "POST",
        `${db(c)}/tables`,
        clean({ key, label: str(c, "label"), fields: initialFields(c) }),
      )) as Json;
      show(c, answer, () => `Created table ${answer.table.key}\n${tableLines(answer.table)}`);
    },
  },
  {
    path: ["databases", "tables", "update"],
    summary:
      "Change a table's label (Owner). --updated-at (from `tables get`) refuses overwriting a newer change",
    example:
      'agenticid databases tables update dbs_abc123 orders --label "Customer orders" --updated-at 1765540800000',
    positionals: [DB_ARG, TABLE_ARG],
    flags: [
      { name: "label", type: "string", description: "The new label" },
      {
        name: "updated-at",
        type: "number",
        description:
          "Required: the table's updated-at you read with `tables get`; a different current value is refused (409 version_conflict)",
      },
    ],
    auth: true,
    run: async (c) => {
      const label = need(c, "label");
      const updatedAt = needNumber(
        c,
        "updated-at",
        "read the table's updated-at with `databases tables get` (shown as `Updated-at`, `updatedAt` in --json) and pass it back, so this change never replaces a newer one",
      );
      const answer = (await c.call("PATCH", tablePath(c), { label, updatedAt })) as Json;
      show(c, answer, () => tableLines(answer.table));
    },
  },
  {
    path: ["databases", "tables", "archive"],
    summary: "Archive a table (Owner); its rows are kept",
    example: "agenticid databases tables archive dbs_abc123 orders",
    positionals: [DB_ARG, TABLE_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("POST", `${tablePath(c)}/archive`)) as Json;
      show(c, answer, () => `Archived table ${answer.table.key}\n`);
    },
  },

  // ---- fields ----
  {
    path: ["databases", "fields", "list"],
    summary: "List a table's fields",
    example: "agenticid databases fields list dbs_abc123 orders",
    positionals: [DB_ARG, TABLE_ARG],
    flags: [{ name: "archived", type: "boolean", description: "Include archived fields" }],
    auth: true,
    run: async (c) => {
      const answer = (await c.call(
        "GET",
        `${tablePath(c)}/fields${query({ archived: bool(c, "archived") ? "true" : undefined })}`,
      )) as Json;
      show(c, answer, () => lines(answer.fields.map(fieldRow), FIELD_HEAD, "No fields"));
    },
  },
  {
    path: ["databases", "fields", "get"],
    summary: "Show one field by its full key",
    example: "agenticid databases fields get dbs_abc123 orders contact_email__email",
    positionals: [DB_ARG, TABLE_ARG, FIELD_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("GET", fieldPath(c))) as Json;
      show(c, answer, () => fieldLines(answer.field));
    },
  },
  {
    path: ["databases", "fields", "add"],
    summary:
      "Add a field from a bare name and a type (Owner); its full key is <name>__<type suffix>",
    example:
      "agenticid databases fields add dbs_abc123 orders --name contact_email --type email --required",
    positionals: [DB_ARG, TABLE_ARG],
    flags: [
      {
        name: "name",
        type: "string",
        description:
          "The bare name: lower case letters, digits and single underscores. Never the type suffix; `__` is refused",
      },
      { name: "type", type: "string", description: `The type: ${FIELD_TYPES.join(", ")}` },
      {
        name: "label",
        type: "string",
        description: "What the console shows (default: made from the name)",
      },
      {
        name: "required",
        type: "boolean",
        description: "Every row needs a value (existing rows need a default)",
      },
      {
        name: "default",
        type: "string",
        description: "The value new rows take when none is given",
      },
      ...SETTINGS_FLAGS,
    ],
    auth: true,
    run: async (c) => {
      const name = need(c, "name");
      const type = need(c, "type");
      bare(name, "name", "name", "invalid_field");
      const body = clean({
        name,
        type,
        label: str(c, "label"),
        required: maybe(c, "required"),
        default: str(c, "default") === undefined ? undefined : defaultFor(type, str(c, "default")!),
        settings: settingsOf(c),
      });
      const answer = (await c.call("POST", `${tablePath(c)}/fields`, body)) as Json;
      show(c, answer, () => `Added ${answer.field.key}\n${fieldLines(answer.field)}`);
    },
  },
  {
    path: ["databases", "fields", "update"],
    summary:
      "Rename a field, change its type, label, rules or default (Owner); --preview only reports the effect on the rows",
    example:
      "agenticid databases fields update dbs_abc123 orders units__integer --type decimal --updated-at 1765540800000",
    positionals: [DB_ARG, TABLE_ARG, FIELD_ARG],
    flags: [
      {
        name: "name",
        type: "string",
        description: "The new bare name (never with `__`); the full key changes with it",
      },
      {
        name: "type",
        type: "string",
        description: `The new type: ${FIELD_TYPES.join(", ")}. Values are converted; the ones that cannot be are reported first`,
      },
      { name: "label", type: "string", description: "The new label" },
      {
        name: "required",
        type: "boolean",
        description: "Every row needs a value (--optional to allow empty)",
      },
      { name: "optional", type: "boolean", description: "Rows may leave the field empty" },
      { name: "default", type: "string", description: "The new default value (`null` removes it)" },
      ...SETTINGS_FLAGS,
      {
        name: "clear-invalid",
        type: "boolean",
        description: "Empty the values that cannot be converted instead of refusing the change",
      },
      {
        name: "preview",
        type: "boolean",
        description:
          "Only report what would change (rows, invalid values, samples); change nothing. Needs no --updated-at",
      },
      {
        name: "updated-at",
        type: "number",
        description:
          "The field's updated-at you read with `fields get`. Required unless --preview; a different current value is refused (409 version_conflict)",
      },
    ],
    auth: true,
    run: async (c) => {
      bare(str(c, "name"), "name", "name", "invalid_field");
      if (bool(c, "required") && bool(c, "optional")) {
        throw usage("Give --required or --optional, not both");
      }
      const preview = given(c, "preview") ? maybe(c, "preview") : undefined;
      const updatedAt = preview
        ? num(c, "updated-at")
        : needNumber(
            c,
            "updated-at",
            "read the field's updated-at with `databases fields get` (shown as `Updated-at`, `updatedAt` in --json) and pass it back, so this change never replaces a newer one. Only --preview can go without it",
          );
      let def: unknown;
      if (str(c, "default") !== undefined) {
        const type =
          str(c, "type") ?? (((await c.call("GET", fieldPath(c))) as Json).field.type as string);
        def = defaultFor(type, str(c, "default")!);
      }
      const body = clean({
        name: str(c, "name"),
        type: str(c, "type"),
        label: str(c, "label"),
        required: bool(c, "optional") ? false : maybe(c, "required"),
        default: def,
        settings: settingsOf(c),
        clearInvalid: given(c, "clear-invalid") ? maybe(c, "clear-invalid") : undefined,
        preview,
        updatedAt,
      });
      const answer = (await c.call("PATCH", fieldPath(c), body)) as Json;
      const { impact } = answer;
      show(
        c,
        answer,
        () =>
          `${answer.applied ? "Changed" : "Preview, nothing changed"}: ${answer.field.key}\nImpact   ${impact.rows} rows, ${impact.invalid} cannot be converted, ${impact.rewrites} rewritten\n${impact.samples.map((s: Json) => `  ${s.id}  ${JSON.stringify(s.value)}  ${s.message}\n`).join("")}${fieldLines(answer.field)}`,
      );
    },
  },
  {
    path: ["databases", "fields", "archive"],
    summary: "Archive a field (Owner); its values are kept",
    example: "agenticid databases fields archive dbs_abc123 orders contact_email__email",
    positionals: [DB_ARG, TABLE_ARG, FIELD_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("POST", `${fieldPath(c)}/archive`)) as Json;
      show(c, answer, () => `Archived ${answer.field.key}\n`);
    },
  },

  // ---- rows ----
  {
    path: ["databases", "rows", "list"],
    summary: "List a table's rows, with search, filters, sorting and paging",
    example:
      "agenticid databases rows list dbs_abc123 orders --filter units__integer:gte:10 --sort -created_at --limit 20",
    positionals: [DB_ARG, TABLE_ARG],
    flags: [
      ...PAGE.map((f) =>
        f.name === "limit"
          ? { ...f, description: "How many per page (default 50, at most 200)" }
          : f,
      ),
      {
        name: "search",
        short: "q",
        type: "string",
        description: "Keep rows whose text fields contain this (up to 100 characters)",
      },
      {
        name: "sort",
        type: "string",
        description: "A full field key, created_at or updated_at; a leading `-` sorts descending",
      },
      { name: "filter", type: "repeat", description: FILTER_HELP },
      { name: "fields", type: "list", description: "Only these full keys (comma-separated)" },
      { name: "archived", type: "boolean", description: "List archived rows instead" },
      { name: "all", type: "boolean", description: "Follow the cursors and return every page" },
    ],
    auth: true,
    run: async (c) => {
      const answer = await rowsAnswer(c);
      show(
        c,
        answer,
        () =>
          rowsTable(answer.rows) +
          (answer.total !== null && answer.total !== undefined
            ? `${answer.total} matching\n`
            : "") +
          more(answer),
      );
    },
  },
  {
    path: ["databases", "rows", "get"],
    summary: "Show one row with its version",
    example: "agenticid databases rows get dbs_abc123 orders rec_abc123",
    positionals: [DB_ARG, TABLE_ARG, ROW_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("GET", rowPath(c))) as Json;
      show(c, answer, () => rowLines(answer.row));
    },
  },
  {
    path: ["databases", "rows", "add"],
    summary:
      "Add a row (Editor); values are keyed by full field keys, missing ones take their default",
    example:
      "agenticid databases rows add dbs_abc123 orders --set customer__text=Acme --set units__integer=12",
    positionals: [DB_ARG, TABLE_ARG],
    flags: DATA_FLAGS,
    auth: true,
    run: async (c) => {
      const answer = (await c.call("POST", `${tablePath(c)}/rows`, { data: rowData(c) })) as Json;
      show(c, answer, () => `Added ${answer.row.id}\n${rowLines(answer.row)}`);
    },
  },
  {
    path: ["databases", "rows", "update"],
    summary:
      "Change a row (Editor); only the values you give change. --version (from `rows get`) refuses overwriting a newer change",
    example:
      "agenticid databases rows update dbs_abc123 orders rec_abc123 --set units__integer=14 --version 1",
    positionals: [DB_ARG, TABLE_ARG, ROW_ARG],
    flags: [
      ...DATA_FLAGS,
      {
        name: "version",
        type: "number",
        description:
          "Required: the version you read with `rows get`; a different current version is refused (409 version_conflict)",
      },
    ],
    auth: true,
    run: async (c) => {
      const version = needNumber(
        c,
        "version",
        "read the row's version with `databases rows get` (shown as `version`) and pass it back, so this update never replaces a newer edit",
      );
      const answer = (await c.call("PATCH", rowPath(c), { data: rowData(c), version })) as Json;
      show(c, answer, () => `Updated ${answer.row.id}\n${rowLines(answer.row)}`);
    },
  },
  {
    path: ["databases", "rows", "archive"],
    summary: "Archive a row (Editor); it leaves the default list and keeps its timeline",
    example: "agenticid databases rows archive dbs_abc123 orders rec_abc123",
    positionals: [DB_ARG, TABLE_ARG, ROW_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("POST", `${rowPath(c)}/archive`)) as Json;
      show(c, answer, () => `Archived ${answer.row.id}\n`);
    },
  },

  // ---- timeline and comments ----
  {
    path: ["databases", "timeline"],
    summary: "Show a row's timeline: its comments and its changes, oldest first, with the counts",
    example: "agenticid databases timeline dbs_abc123 orders rec_abc123 --filter comments",
    positionals: [DB_ARG, TABLE_ARG, ROW_ARG],
    flags: [
      { name: "filter", type: "string", description: "all, comments or activity (default: all)" },
      ...PAGE,
    ],
    auth: true,
    run: async (c) => {
      const answer = (await c.call(
        "GET",
        `${rowPath(c)}/timeline${query({ filter: str(c, "filter"), limit: num(c, "limit"), cursor: str(c, "cursor") })}`,
      )) as Json;
      show(
        c,
        answer,
        () =>
          `All ${answer.counts.all}, comments ${answer.counts.comments}, activity ${answer.counts.activity}\n${lines(answer.entries.map(entryRow), ["ID", "WHEN", "KIND", "BY", "WHAT"], "Nothing yet")}${more(answer)}`,
      );
    },
  },
  {
    path: ["databases", "comments", "add"],
    summary: "Comment on a row (Commenter)",
    example:
      'agenticid databases comments add dbs_abc123 orders rec_abc123 --body "Shipped on Monday"',
    positionals: [DB_ARG, TABLE_ARG, ROW_ARG],
    flags: [{ name: "body", type: "string", description: "The comment (1 to 1000 characters)" }],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("POST", `${rowPath(c)}/comments`, {
        body: need(c, "body"),
      })) as Json;
      show(c, answer, () => `Commented (${answer.comment.id})\n`);
    },
  },
  {
    path: ["databases", "comments", "get"],
    summary: "Show one comment",
    example: "agenticid databases comments get dbs_abc123 cm_abc123",
    positionals: [
      DB_ARG,
      {
        name: "comment",
        description: "Comment id (cm_…, see `databases timeline`)",
        required: true,
      },
    ],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("GET", `${db(c)}/comments/${enc(c, 1)}`)) as Json;
      const m = answer.comment;
      show(
        c,
        answer,
        () =>
          `${m.id}  on ${m.tableKey}/${m.rowId}\nBy       ${m.author}\nWritten  ${iso(m.createdAt)}${m.editedAt ? `, edited ${iso(m.editedAt)}` : ""}\n\n${m.body}\n`,
      );
    },
  },
  {
    path: ["databases", "comments", "edit"],
    summary: "Change your own comment",
    example: 'agenticid databases comments edit dbs_abc123 cm_abc123 --body "Shipped on Tuesday"',
    positionals: [DB_ARG, { name: "comment", description: "Comment id (cm_…)", required: true }],
    flags: [{ name: "body", type: "string", description: "The new text (1 to 1000 characters)" }],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("PATCH", `${db(c)}/comments/${enc(c, 1)}`, {
        body: need(c, "body"),
      })) as Json;
      show(c, answer, () => `Edited ${answer.comment.id}\n`);
    },
  },
  {
    path: ["databases", "comments", "remove"],
    summary:
      "Remove a comment: its author, or an Owner. The text disappears; the timeline notes who removed it",
    example: "agenticid databases comments remove dbs_abc123 cm_abc123",
    positionals: [DB_ARG, { name: "comment", description: "Comment id (cm_…)", required: true }],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("DELETE", `${db(c)}/comments/${enc(c, 1)}`)) as Json;
      show(c, answer, () => `Removed ${answer.id}\n`);
    },
  },

  // ---- sharing ----
  {
    path: ["databases", "grants", "list"],
    summary: "List who can open a database and with which role (Owner)",
    example: "agenticid databases grants list dbs_abc123",
    positionals: [DB_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("GET", `${db(c)}/grants`)) as Json;
      show(c, answer, () => lines(answer.grants.map(grantRow), GRANT_HEAD, "No grants"));
    },
  },
  {
    path: ["databases", "grants", "grant"],
    summary: `Give an agent, an agent team, a person or the whole workspace a role (${ROLES}) on a database (Owner)`,
    example: [
      "agenticid databases grants grant dbs_abc123 --agent ada --role editor",
      "agenticid databases grants grant dbs_abc123 --team Finance --role viewer",
      "# All Agents: every active agent",
      'agenticid databases grants grant dbs_abc123 --team "All Agents" --role viewer',
      "# A person: they use the console, whatever agent they act as (they must be workspace members who have signed in)",
      "agenticid databases grants grant dbs_abc123 --user ada@example.com --role commenter",
      "# The whole workspace: every agent and every member",
      "agenticid databases grants grant dbs_abc123 --workspace --role viewer",
    ].join("\n"),
    positionals: [DB_ARG],
    flags: [
      { name: "agent", type: "string", description: "The agent: id (ag_…) or slug" },
      {
        name: "team",
        type: "string",
        description:
          "The agent team: id (tm_…) or exact name (All Agents grants every active agent)",
      },
      {
        name: "user",
        type: "string",
        description:
          "A person of the workspace: id (us_…, see `databases candidates`) or email; they must be a workspace member who has signed in",
      },
      {
        name: "workspace",
        type: "boolean",
        description: "The whole workspace: every agent and every member",
      },
      { name: "role", type: "string", description: `viewer, commenter, editor or owner` },
    ],
    auth: true,
    run: async (c) => {
      const agent = str(c, "agent");
      const team = str(c, "team");
      const user = str(c, "user");
      const whole = bool(c, "workspace");
      if (
        [agent !== undefined, team !== undefined, user !== undefined, whole].filter(Boolean)
          .length !== 1
      ) {
        throw usage("Give --agent, --team, --user or --workspace (one of them)");
      }
      const role = need(c, "role");
      const body =
        agent === undefined
          ? team === undefined
            ? user !== undefined
              ? { subjectType: "user", subjectId: await personId(c, user), role }
              : {
                  subjectType: "workspace",
                  subjectId: ((await c.call("GET", `${db(c)}/candidates`)) as Json).workspace.id,
                  role,
                }
            : { subjectType: "team", subjectId: await teamId(c, team), role }
          : { subjectType: "agent", subjectId: await agentId(c, agent), role };
      const answer = (await c.call("POST", `${db(c)}/grants`, body)) as Json;
      show(
        c,
        answer,
        () => `${answer.grant.subject.name} is ${answer.grant.role} (${answer.grant.id})\n`,
      );
    },
  },
  {
    path: ["databases", "grants", "update"],
    summary: "Change the role of a grant (Owner); the last Owner cannot be demoted",
    example: "agenticid databases grants update dbs_abc123 dg_abc123 --role viewer",
    positionals: [
      DB_ARG,
      {
        name: "grant",
        description: "Grant id (dg_…, see `databases grants list`)",
        required: true,
      },
    ],
    flags: [{ name: "role", type: "string", description: "viewer, commenter, editor or owner" }],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("PATCH", `${db(c)}/grants/${enc(c, 1)}`, {
        role: need(c, "role"),
      })) as Json;
      show(c, answer, () => `${answer.grant.subject.name} is now ${answer.grant.role}\n`);
    },
  },
  {
    path: ["databases", "grants", "revoke"],
    summary: "Take a grant away (Owner); the last Owner cannot be removed",
    example: "agenticid databases grants revoke dbs_abc123 dg_abc123",
    positionals: [DB_ARG, { name: "grant", description: "Grant id (dg_…)", required: true }],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("DELETE", `${db(c)}/grants/${enc(c, 1)}`)) as Json;
      show(c, answer, () => `Revoked ${answer.id}\n`);
    },
  },
  {
    path: ["databases", "candidates"],
    summary:
      "List the agents, agent teams, people and the workspace you can give a role on this database (Owner)",
    example: "agenticid databases candidates dbs_abc123",
    positionals: [DB_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("GET", `${db(c)}/candidates`)) as Json;
      show(c, answer, () =>
        lines(
          [
            ...answer.agents.map((a: Json) => [a.id, "agent", a.name, a.slug]),
            ...answer.teams.map((t: Json) => [t.id, "team", t.name, t.label]),
            ...(answer.people ?? []).map((p: Json) => [p.id, "person", p.name, p.email]),
            ...(answer.workspace
              ? [
                  [
                    answer.workspace.id,
                    "workspace",
                    answer.workspace.name,
                    "every agent and every member",
                  ],
                ]
              : []),
          ],
          ["ID", "TYPE", "NAME", "DETAIL"],
          "Nobody left to add",
        ),
      );
    },
  },
];
