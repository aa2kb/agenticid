/**
 * Sample workspace search for the Agentframe design preview: invented items answered in the browser in place of /api/search, so
 * the real search screen (scope menu, results, empty and error states, Show more, opening a result and Back) can be reviewed
 * without signing in. This is NOT the search engine: the matcher below is a few lines over words and a short synonym list, only to
 * make the screen respond. The real rules (permissions, the Cloudflare index, rechecks) are in src/server/search and are covered
 * by tests/server/search*.test.ts. Nothing here reaches a server or a database.
 */
import type { SearchPage, SearchResult } from "./api";

const NOW = Date.UTC(2026, 11, 14, 9, 0);
const DAY = 86_400_000;
const ORIGIN = "https://app.agenticid.cloud/app/items";

type Entry = { ref: string; kind: string; typeLabel: string; area: string; title: string; text: string; path: { label: string; ref: string | null; path: string }[]; daysAgo: number };

const where = (label: string, path: string, ref: string | null = null) => ({ label, ref, path });

const OPERATIONS = [where("Databases", "/app/databases"), where("Operations", "/app/items/database/db_requests", "database/db_requests"), where("Requests", "/app/items/table/db_requests/requests", "table/db_requests/requests")];

const FIXED: Entry[] = [
  { ref: "row/db_requests/requests/rw_delivery", kind: "row", typeLabel: "Database row", area: "databases", title: "Confirm revised delivery window", text: "Customer Northwind Traders asked to move delivery to Tuesday morning. Waiting for the carrier to confirm the window.", path: OPERATIONS, daysAgo: 0 },
  { ref: "file/fl_brief", kind: "file", typeLabel: "Drive file", area: "drive", title: "Delivery brief.pdf", text: "How we hand a delivery to a carrier: vendor onboarding, supplier payment terms, certificate of insurance and the checklist.", path: [where("Drive", "/app/drive"), where("Briefs", "/app/items/folder/fo_briefs", "folder/fo_briefs")], daysAgo: 6 },
  { ref: "task/tk_carrier", kind: "task", typeLabel: "Task", area: "tasks", title: "Confirm carrier slot for Northwind", text: "Call the carrier and confirm the Tuesday delivery slot.", path: [where("Tasks", "/app/tasks"), where("Delivery follow-ups", "/app/items/list/tl_followups", "list/tl_followups")], daysAgo: 1 },
  { ref: "event/ev_standup", kind: "event", typeLabel: "Event", area: "calendar", title: "Operations stand-up", text: "Daily meeting of the operations agents about open deliveries.", path: [where("Calendar", "/app/calendar"), where("Operations calendar", "/app/items/calendar/operations", "calendar/operations")], daysAgo: 2 },
  { ref: "message/ms_invoice", kind: "message", typeLabel: "Message", area: "inbox", title: "Invoice 2291 for the March shipment", text: "Please find the invoice for the March shipment attached. Payment is due in 30 days.", path: [where("Inbox", "/app/inbox"), where("Billing inbox", "/app/items/inbox/billing", "inbox/billing")], daysAgo: 3 },
  { ref: "agent/operations", kind: "agent", typeLabel: "Agent", area: "agents", title: "Operations", text: "Operations agent: deliveries, carriers and customer requests.", path: [where("Agents", "/app/agents")], daysAgo: 20 },
];

/** 30 more requests, so a broad search has a second page ("Show more"). */
const REQUESTS: Entry[] = Array.from({ length: 30 }, (_, i) => ({
  ref: `row/db_requests/requests/rw_${i + 1}`,
  kind: "row",
  typeLabel: "Database row",
  area: "databases",
  title: `Delivery request ${i + 1} for Northwind`,
  text: `Request ${i + 1}: delivery for Northwind Traders, waiting for customer.`,
  path: OPERATIONS,
  daysAgo: 4 + i,
}));

const CORPUS = [...FIXED, ...REQUESTS];

/** A few words that mean nearly the same, to show "by meaning" in the sample. */
const SAME: Record<string, string[]> = {
  supplier: ["vendor"],
  vendor: ["supplier"],
  bill: ["invoice", "payment"],
  invoice: ["bill", "payment"],
  meeting: ["stand-up", "event"],
  shipment: ["delivery"],
  courier: ["carrier"],
};

const words = (text: string) => text.toLowerCase().match(/[a-z0-9][a-z0-9-]*/g) ?? [];
const STOP = new Set(["the", "a", "an", "of", "for", "to", "in", "and", "do", "we", "how", "from", "our", "is"]);

function score(entry: Entry, query: string): number {
  const hay = `${entry.title} ${entry.text}`.toLowerCase();
  let total = 0;
  for (const word of words(query).filter((w) => !STOP.has(w))) {
    if (hay.includes(word)) total += 2 + (entry.title.toLowerCase().includes(word) ? 2 : 0);
    else if ((SAME[word] ?? []).some((alike) => hay.includes(alike))) total += 1;
  }
  return total;
}

const AREAS: Record<string, string> = { drive: "Drive", inbox: "Inbox", databases: "Databases", tasks: "Tasks", calendar: "Calendar", agents: "Agents" };
/** The only places a reference may name here; any other, hidden or unknown, answers alike (as the real search does). */
const PLACES: Record<string, { label: string; match: (entry: Entry) => boolean }> = {
  "database/db_requests": { label: "Operations", match: (e) => e.ref.startsWith("row/db_requests/") },
  "folder/fo_briefs": { label: "Briefs", match: (e) => e.ref === "file/fl_brief" },
};

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function answer(params: URLSearchParams): Response {
  let query = (params.get("query") ?? "").trim();
  let scope = params.get("scope") ?? "";
  const typed = /^in:(\S+)\s*/i.exec(query);
  if (typed) {
    scope = scope || typed[1]!;
    query = query.slice(typed[0].length).trim();
  }
  if (!query) return json(400, { error: { code: "invalid_request", message: "Give something to search for." } });
  if (query.toLowerCase() === "offline") return json(503, { error: { code: "search_unavailable", message: "Search is not available right now." } });
  const key = scope.toLowerCase();
  const place = PLACES[scope.replace(/^.*\/app\/items\//, "")];
  if (key && key !== "all" && !AREAS[key] && !place) return json(404, { error: { code: "scope_not_found", message: "Not found" } });
  const label = !key || key === "all" ? "All sources" : (AREAS[key] ?? place!.label);
  const inScope = (entry: Entry) => (!key || key === "all" ? true : AREAS[key] ? entry.area === key : place!.match(entry));
  const ranked = CORPUS.filter(inScope)
    .map((entry) => ({ entry, score: score(entry, query) }))
    .filter((hit) => hit.score > 0)
    .sort((a, b) => b.score - a.score || a.entry.daysAgo - b.entry.daysAgo);
  const limit = Math.min(Math.max(Number(params.get("limit")) || 20, 1), 50);
  const offset = Number(params.get("cursor") ? atob(params.get("cursor")!) : 0) || 0;
  const slice = ranked.slice(offset, offset + limit);
  const results: SearchResult[] = slice.map(({ entry }) => ({
    ref: entry.ref,
    kind: entry.kind,
    typeLabel: entry.typeLabel,
    title: entry.title,
    snippet: entry.text.length > 120 ? `${entry.text.slice(0, 117)}…` : entry.text,
    path: entry.path,
    date: new Date(NOW - entry.daysAgo * DAY).toISOString(),
    url: `${ORIGIN}/${entry.ref}`,
    link: `/app/items/${entry.ref}`,
  }));
  const next = offset + limit < ranked.length ? btoa(String(offset + limit)) : null;
  const page: SearchPage = { query, scope: { value: key === "all" ? "" : scope, label }, results, next };
  return json(200, page);
}

let installed = false;

export function installSampleSearch(): void {
  if (installed || typeof window === "undefined") return;
  installed = true;
  const original = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url, window.location.origin);
    if (url.pathname !== "/api/search") return original(input, init);
    return answer(url.searchParams);
  };
}
