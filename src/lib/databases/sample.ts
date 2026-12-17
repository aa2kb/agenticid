/**
 * Sample Databases for the Agentframe design preview (issue 140): invented accounts and contacts, served from the
 * browser to the Databases screen in place of /api/databases, so the real screen can be reviewed without signing in.
 * Reads answer from memory (search, sort and filters work); every change is refused with a plain
 * message. Nothing here reaches a server or a database.
 */
import type { ApiField, Candidates, Database, Grant, Overview, Row, RowsPage, Table, Timeline, TimelineEntry, Usage } from "./types";
import type { Shown } from "./fields";

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 12, 9, 0);
const AGENTS = [
  { id: "ag_billing", name: "Billing", slug: "billing" },
  { id: "ag_operations", name: "Operations", slug: "operations" },
  { id: "ag_research", name: "Research", slug: "research" },
  { id: "ag_support", name: "Support", slug: "support" },
];

const usage: Usage = { usedBytes: 38_000_000, limitBytes: 10 * 1024 ** 3, availableBytes: 10 * 1024 ** 3 - 38_000_000, measuredAt: NOW - DAY / 8, state: "measured", ratio: 0.0035 };

const database = (id: string, name: string, description: string, team: string | null, role: Database["role"]): Database => ({
  id,
  name,
  description,
  status: "active",
  scope: team ? { type: "team", teamId: `tm_${team.toLowerCase()}`, teamName: team } : { type: "personal", teamId: null, teamName: null },
  role,
  creator: { id: "ag_operations", name: "Operations" },
  storage: "ready",
  usage,
  createdAt: NOW - 60 * DAY,
  updatedAt: NOW - 2 * DAY,
});

const DATABASES: Database[] = [
  database("db_accounts", "Customer accounts", "Accounts, renewals and who looks after them.", "Customer", "owner"),
  database("db_invoices", "Invoice log", "Every invoice the agents have handled this quarter.", "Finance", "editor"),
];

const field = (position: number, name: string, suffix: string, type: ApiField["type"], label: string, extra: Partial<ApiField> = {}): ApiField => ({
  id: `fd_${name}`,
  name,
  type,
  key: `${name}__${suffix}`,
  label,
  required: false,
  default: null,
  settings: {},
  position,
  archived: false,
  updatedAt: NOW - 30 * DAY,
  ...extra,
});

const options = (...labels: string[]) => labels.map((label) => ({ key: label.toLowerCase().replaceAll(" ", "-"), label }));

const ACCOUNT_FIELDS: ApiField[] = [
  field(0, "account", "text", "short_text", "Account", { required: true, settings: { maxLength: 255 } }),
  field(1, "owner", "person", "person", "Owner"),
  field(2, "plan", "select", "single_select", "Plan", { settings: { options: options("Starter", "Team", "Enterprise") } }),
  field(3, "mrr", "decimal", "decimal", "Monthly revenue", { settings: { precision: 12, scale: 2 } }),
  field(4, "renewal", "date", "date", "Renewal"),
  field(5, "health", "select", "single_select", "Health", { settings: { options: options("Healthy", "Watch", "At risk") } }),
  field(6, "active", "checkbox", "checkbox", "Active"),
  field(7, "contact", "email", "email", "Contact email"),
  field(8, "notes", "longtext", "long_text", "Notes"),
];
const CONTACT_FIELDS: ApiField[] = [
  field(0, "person", "text", "short_text", "Name", { required: true, settings: { maxLength: 255 } }),
  field(1, "email", "email", "email", "Email"),
  field(2, "account", "relation", "relation", "Account", { settings: { table: "accounts" } }),
];
const INVOICE_FIELDS: ApiField[] = [
  field(0, "number", "text", "short_text", "Invoice", { required: true, settings: { maxLength: 255 } }),
  field(1, "supplier", "text", "short_text", "Supplier"),
  field(2, "amount", "decimal", "decimal", "Amount", { settings: { precision: 12, scale: 2 } }),
  field(3, "due", "date", "date", "Due"),
  field(4, "paid", "checkbox", "checkbox", "Paid"),
];

const table = (key: string, label: string, position: number, fields: ApiField[]): Table => ({ key, label, position, archived: false, updatedAt: NOW - 30 * DAY, fields });

const TABLES: Record<string, Table[]> = {
  db_accounts: [table("accounts", "Accounts", 0, ACCOUNT_FIELDS), table("contacts", "Contacts", 1, CONTACT_FIELDS)],
  db_invoices: [table("invoices", "Invoices", 0, INVOICE_FIELDS)],
};

const COMPANIES = ["Northwind", "Harbor & Pine", "Lumen Works", "Oakridge", "Brightside", "Kestrel", "Atlas Freight", "Meridian", "Copperleaf", "Blue Fjord", "Tidewater", "Granite Peak"];
const SUFFIX = ["Ltd", "Group", "Studio", "Foods", "Labs", "Partners"];
const PLANS = ["starter", "team", "enterprise"];
const HEALTH = ["healthy", "healthy", "watch", "healthy", "at-risk"];

const row = (id: string, index: number, data: Record<string, Shown>): Row => ({
  id,
  version: 1 + (index % 3),
  createdAt: NOW - (90 - index) * DAY,
  updatedAt: NOW - (index % 20) * DAY,
  createdBy: AGENTS[index % AGENTS.length]!.id,
  updatedBy: AGENTS[(index + 1) % AGENTS.length]!.id,
  archivedAt: null,
  data,
});

const ACCOUNTS: Row[] = Array.from({ length: 60 }, (_, i) => {
  const name = `${COMPANIES[i % COMPANIES.length]} ${SUFFIX[Math.floor(i / COMPANIES.length) % SUFFIX.length]}`;
  const month = 1 + (i % 12);
  return row(`rw_acc_${i + 1}`, i, {
    account__text: name,
    owner__person: AGENTS[i % AGENTS.length]!.id,
    plan__select: PLANS[i % 3]!,
    mrr__decimal: `${(300 + ((i * 137) % 4200)).toFixed(0)}.${String((i * 7) % 100).padStart(2, "0")}`,
    renewal__date: `2027-${String(month).padStart(2, "0")}-${String(1 + ((i * 3) % 28)).padStart(2, "0")}`,
    health__select: HEALTH[i % HEALTH.length]!,
    active__checkbox: i % 9 !== 0,
    contact__email: `hello@${name.toLowerCase().replace(/[^a-z]+/g, "")}.example`,
    notes__longtext: i % 4 === 0 ? "Asked for a quote on the next tier. Billing is following up after the renewal call." : null,
  });
});
const CONTACTS: Row[] = Array.from({ length: 18 }, (_, i) =>
  row(`rw_con_${i + 1}`, i, { person__text: ["Maya", "Jonas", "Priya", "Tomas", "Lena", "Omar"][i % 6] + ` ${["Hart", "Berg", "Rao", "Novak", "Ortiz"][i % 5]}`, email__email: `contact${i + 1}@example.test`, account__relation: ACCOUNTS[i]!.id }),
);
const INVOICES: Row[] = Array.from({ length: 24 }, (_, i) =>
  row(`rw_inv_${i + 1}`, i, {
    number__text: `INV-${2020 + i}`,
    supplier__text: ["Northwind Accounts", "Harbor Print", "Lumen Cloud", "Oakridge Supplies"][i % 4]!,
    amount__decimal: `${(120 + ((i * 53) % 900)).toFixed(0)}.00`,
    due__date: `2026-12-${String(1 + (i % 28)).padStart(2, "0")}`,
    paid__checkbox: i % 3 === 0,
  }),
);

const ROWS: Record<string, Row[]> = { "db_accounts/accounts": ACCOUNTS, "db_accounts/contacts": CONTACTS, "db_invoices/invoices": INVOICES };

const GRANTS: Grant[] = [
  { id: "gr_1", subject: { type: "team", id: "tm_customer", name: "Customer", kind: "custom" }, role: "owner", createdAt: NOW - 60 * DAY, updatedAt: NOW - 60 * DAY },
  { id: "gr_2", subject: { type: "agent", id: "ag_billing", name: "Billing" }, role: "editor", createdAt: NOW - 40 * DAY, updatedAt: NOW - 40 * DAY },
  { id: "gr_3", subject: { type: "agent", id: "ag_research", name: "Research" }, role: "viewer", createdAt: NOW - 20 * DAY, updatedAt: NOW - 20 * DAY },
];

const CANDIDATES: Candidates = {
  agents: AGENTS,
  teams: [
    { id: "tm_all", name: "All Agents", kind: "all_agents", label: "All Agents" },
    { id: "tm_customer", name: "Customer", kind: "custom", label: "Customer" },
    { id: "tm_finance", name: "Finance", kind: "custom", label: "Finance" },
  ],
  people: [{ id: "us_sample", name: "Sample person", email: "person@example.test" }],
  workspace: { id: "ws_sample", name: "Sample team" },
};

const TIMELINE: TimelineEntry[] = [
  { id: "tl_1", kind: "activity", action: "created", actor: "ag_operations", createdAt: NOW - 60 * DAY, changes: [] },
  { id: "tl_2", kind: "comment", author: "ag_billing", body: "Renewal quote sent; waiting for their reply.", createdAt: NOW - 9 * DAY, editedAt: null },
  { id: "tl_3", kind: "activity", action: "updated", actor: "ag_support", createdAt: NOW - 4 * DAY, changes: [] },
];

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const refuse = () => json({ error: { code: "preview_read_only", message: "This is a design preview with sample data, so nothing is saved." } }, 403);

const blank = (v: unknown) => v === undefined || v === null || v === "";
const same = (v: unknown, want: string) => String(v ?? "").toLowerCase() === want.toLowerCase();
const number = (v: unknown, want: string) => (Number.isNaN(Number(v)) || Number.isNaN(Number(want)) ? String(v ?? "").localeCompare(want) : Number(v) - Number(want));

/** One `<key>:<operator>[:<value>]` filter, as the API takes it (eq, neq, gt, gte, lt, lte, contains, in, empty, notempty). */
function matches(row: Row, text: string): boolean {
  const [key = "", op = "", ...rest] = text.split(":");
  const want = rest.join(":");
  const v = row.data[key];
  switch (op) {
    case "eq": return same(v, want);
    case "neq": return !same(v, want);
    case "gt": return number(v, want) > 0;
    case "gte": return number(v, want) >= 0;
    case "lt": return number(v, want) < 0;
    case "lte": return number(v, want) <= 0;
    case "contains": return String(v ?? "").toLowerCase().includes(want.toLowerCase());
    case "in": return want.split(",").some((w) => same(v, w.trim()));
    case "empty": return blank(v);
    case "notempty": return !blank(v);
    default: return true;
  }
}

function rowsPage(rows: Row[], params: URLSearchParams): RowsPage {
  const q = params.get("q")?.trim().toLowerCase();
  let list = q ? rows.filter((r) => Object.values(r.data).some((v) => typeof v === "string" && v.toLowerCase().includes(q))) : rows;
  const filters = params.getAll("filter");
  if (filters.length) list = list.filter((r) => filters.every((f) => matches(r, f)));
  const sort = params.get("sort");
  if (sort) {
    const desc = sort.startsWith("-");
    const key = desc ? sort.slice(1) : sort;
    list = [...list].sort((a, b) => String(a.data[key] ?? "").localeCompare(String(b.data[key] ?? ""), undefined, { numeric: true }) * (desc ? -1 : 1));
  }
  const limit = Math.min(Number(params.get("limit")) || 50, 200);
  const start = Number(params.get("cursor")) || 0;
  const page = list.slice(start, start + limit);
  const labels: RowsPage["labels"] = {};
  for (const r of page) {
    const account = r.data.account__relation;
    if (typeof account === "string") (labels.account__relation ??= {})[account] = String(ACCOUNTS.find((a) => a.id === account)?.data.account__text ?? account);
  }
  return { rows: page, next: start + limit < list.length ? String(start + limit) : null, total: list.length, labels };
}

function answer(path: string[], params: URLSearchParams): Response {
  if (path.length === 0) return json({ databases: DATABASES });
  const db = DATABASES.find((d) => d.id === path[0]);
  if (!db) return json({ error: { code: "not_found", message: "No such database in the preview." } }, 404);
  const tables = TABLES[db.id] ?? [];
  const [, part, key, sub, id, tail] = path;
  if (!part) return json({ database: db });
  if (part === "overview") {
    const overview: Overview = {
      tables: tables.map((t) => ({ key: t.key, label: t.label, fields: t.fields.length, rows: (ROWS[`${db.id}/${t.key}`] ?? []).length })),
      totals: { tables: tables.length, rows: tables.reduce((n, t) => n + (ROWS[`${db.id}/${t.key}`] ?? []).length, 0) },
    };
    return json(overview);
  }
  if (part === "usage") return json({ usage });
  if (part === "tables" && !key) return json({ tables });
  if (part === "grants") return json({ grants: GRANTS });
  if (part === "candidates") return json(CANDIDATES);
  if (part === "tables" && sub === "rows") {
    const rows = ROWS[`${db.id}/${key}`] ?? [];
    if (!id) return json(rowsPage(rows, params));
    const found = rows.find((r) => r.id === id);
    if (!found) return json({ error: { code: "not_found", message: "No such row in the preview." } }, 404);
    if (tail === "timeline") {
      const timeline: Timeline = { entries: TIMELINE, counts: { all: TIMELINE.length, comments: 1, activity: 2 }, next: null };
      return json(timeline);
    }
    return json({ row: found });
  }
  return json({ error: { code: "not_found", message: "Not part of the preview." } }, 404);
}

let installed = false;

/** Sends the Databases screen's reads to the sample data above. Safe to call more than once; browser only. */
export function installSampleDatabases(): void {
  if (installed || typeof window === "undefined") return;
  installed = true;
  const original = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url, window.location.origin);
    if (!url.pathname.startsWith("/api/databases")) return original(input, init);
    if ((init?.method ?? "GET").toUpperCase() !== "GET") return refuse();
    const path = url.pathname.slice("/api/databases".length).split("/").filter(Boolean).map(decodeURIComponent);
    return answer(path, url.searchParams);
  };
}
