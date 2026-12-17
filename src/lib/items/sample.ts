/**
 * Sample items for the Agentframe design preview: invented records and a small discussion, answered in the browser in place of
 * /api/items so the real item page can be reviewed without signing in. Comments can be written, edited and removed, and
 * live only in this tab; nothing here reaches a server or a database.
 */
import type { Crumb, Item, ItemComment } from "./api";
import { COMMENT_MAX } from "./refs";

const BASE = "https://app.agenticid.cloud/app/items";
const MINUTE = 60_000;
const NOW = Date.UTC(2026, 11, 14, 9, 0);

const area = (label: string, path: string): Crumb => ({
  label,
  path,
  ref: null,
});
const here = (label: string, ref: string): Crumb => ({
  label,
  path: `/app/items/${ref}`,
  ref,
});

const ROW = "row/db_requests/requests/rw_delivery";
const DATABASE = "database/db_requests";
const TABLE = "table/db_requests/requests";

const item = (
  ref: string,
  kind: string,
  id: string,
  title: string,
  subtitle: string,
  typeLabel: string,
  areaName: Item["area"],
  nativePath: string,
  breadcrumbs: Crumb[],
  details: Item["details"],
  chips: Item["chips"],
): Item => ({
  ref,
  kind,
  id,
  title,
  subtitle,
  typeLabel,
  url: `${BASE}/${ref}`,
  path: `/app/items/${ref}`,
  area: areaName,
  nativePath,
  parent: breadcrumbs[breadcrumbs.length - 1]!,
  breadcrumbs: [...breadcrumbs, here(title, ref)],
  details,
  chips,
  access: { read: true, comment: true },
});

const OPERATIONS = [
  area("Databases", "/app/databases"),
  here("Operations", DATABASE),
  here("Requests", TABLE),
];

const ITEMS: Record<string, Item> = {
  [ROW]: item(
    ROW,
    "row",
    "rw_delivery",
    "Confirm revised delivery window",
    "Request in Operations › Requests",
    "Database row",
    "databases",
    "/app/databases?agent=operations&database=db_requests&table=requests&row=rw_delivery",
    OPERATIONS,
    [
      { label: "Owner", value: "Operations" },
      { label: "Status", value: "Waiting for customer" },
      { label: "Customer", value: "Northwind Traders" },
      { label: "Requested window", value: "Tue 16 Dec, 09:00 to 12:00" },
      { label: "Updated", value: "14 Dec 2026, 08:40" },
    ],
    [
      { label: "Priority", value: "High" },
      { label: "Channel", value: "Email" },
      { label: "Comments", value: "4" },
    ],
  ),
  "file/fl_brief": item(
    "file/fl_brief",
    "file",
    "fl_brief",
    "Delivery brief.pdf",
    "File in Drive › Briefs",
    "Drive file",
    "drive",
    "/app/drive?agent=operations",
    [area("Drive", "/app/drive"), here("Briefs", "folder/fo_briefs")],
    [
      { label: "Size", value: "184 KB" },
      { label: "Owner", value: "Operations" },
    ],
    [{ label: "Type", value: "PDF" }],
  ),
  "agent/operations": item(
    "agent/operations",
    "agent",
    "operations",
    "Operations",
    "Agent",
    "Agent",
    "agents",
    "/app/agents/operations",
    [area("Agents", "/app/agents")],
    [
      { label: "Address", value: "operations@northwind.agenticid.cloud" },
      { label: "Status", value: "Active" },
    ],
    [],
  ),
  "task/tk_carrier": item(
    "task/tk_carrier",
    "task",
    "tk_carrier",
    "Confirm carrier slot for Northwind",
    "Task in Delivery follow-ups",
    "Task",
    "tasks",
    "/app/tasks?agent=operations",
    [area("Tasks", "/app/tasks"), here("Delivery follow-ups", "list/tl_followups")],
    [
      { label: "Status", value: "Open" },
      { label: "Due", value: "Mon 15 Dec" },
    ],
    [{ label: "Priority", value: "High" }],
  ),
  "event/ev_standup": item(
    "event/ev_standup",
    "event",
    "ev_standup",
    "Operations stand-up",
    "Event in Operations calendar",
    "Event",
    "calendar",
    "/app/calendar?agent=operations",
    [area("Calendar", "/app/calendar"), here("Operations calendar", "calendar/operations")],
    [
      { label: "When", value: "Tue 16 Dec, 09:30" },
      { label: "Repeats", value: "Every weekday" },
    ],
    [],
  ),
  "message/ms_invoice": item(
    "message/ms_invoice",
    "message",
    "ms_invoice",
    "Invoice 2291 for the March shipment",
    "Message in Billing inbox",
    "Message",
    "inbox",
    "/app/inbox?agent=billing",
    [area("Inbox", "/app/inbox"), here("Billing inbox", "inbox/billing")],
    [
      { label: "From", value: "accounts@northwind.example" },
      { label: "Received", value: "12 Dec 2026, 10:15" },
    ],
    [],
  ),
};

/** The sample requests that make search paginate (`row/db_requests/requests/rw_<n>`, 1 to 30) are generated, not listed. */
const generatedRow = (ref: string): Item | undefined => {
  const n = /^row\/db_requests\/requests\/rw_(\d{1,2})$/.exec(ref)?.[1];
  if (!n || Number(n) < 1 || Number(n) > 30) return undefined;
  return item(
    ref,
    "row",
    `rw_${n}`,
    `Delivery request ${n} for Northwind`,
    "Request in Operations › Requests",
    "Database row",
    "databases",
    "/app/databases?agent=operations&database=db_requests&table=requests",
    OPERATIONS,
    [{ label: "Status", value: "Waiting for customer" }],
    [],
  );
};
const lookup = (ref: string): Item | undefined => ITEMS[ref] ?? generatedRow(ref);

const ME = { type: "member" as const, id: "me", name: "Sam Rivera" };
const people = {
  ops: { type: "agent" as const, id: "ag_operations", name: "Operations" },
  billing: { type: "agent" as const, id: "ag_billing", name: "Billing" },
  priya: { type: "member" as const, id: "u_priya", name: "Priya Nair" },
};

const iso = (offset: number) => new Date(NOW - offset * MINUTE).toISOString();

const comment = (
  ref: string,
  id: string,
  author: ItemComment["author"],
  body: string,
  minutesAgo: number,
  parentId: string | null = null,
): ItemComment => ({
  id,
  ref,
  parentId,
  author,
  body,
  createdAt: iso(minutesAgo),
  editedAt: null,
  removed: false,
  can: { edit: author.id === ME.id, remove: author.id === ME.id },
});

const comments: Record<string, ItemComment[]> = {
  [ROW]: [
    comment(
      ROW,
      "cm_1",
      people.priya,
      "Customer asked to move delivery to Tuesday morning. Can someone confirm the window with the carrier?",
      190,
    ),
    comment(
      ROW,
      "cm_2",
      people.ops,
      "Carrier has a slot between 09:00 and 12:00 on Tuesday. I have asked them to hold it until noon today.",
      150,
      "cm_1",
    ),
    comment(
      ROW,
      "cm_3",
      people.billing,
      "No change to the invoice. Delivery fee stays as quoted.",
      95,
    ),
    comment(
      ROW,
      "cm_4",
      ME,
      "Thanks. Priya, please confirm with Northwind before noon.",
      40,
      "cm_1",
    ),
  ],
  "file/fl_brief": [
    comment(
      "file/fl_brief",
      "cm_5",
      people.ops,
      "Latest version attached to the Northwind request.",
      300,
    ),
  ],
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
const missing = () =>
  json(404, { error: { code: "not_found", message: "Not found" } });

let counter = 100;
let installed = false;

function page(ref: string): unknown {
  const list = comments[ref] ?? [];
  const live = list.filter((c) => !c.removed).length;
  const found = lookup(ref)!;
  return {
    item: { ref, title: found.title, url: found.url },
    comments: list,
    next: null,
    total: live,
    access: found.access,
  };
}

async function answer(
  method: string,
  path: string,
  params: URLSearchParams,
  init: RequestInit | undefined,
): Promise<Response> {
  const body = init?.body
    ? (JSON.parse(String(init.body)) as {
        ref?: string;
        body?: string;
        parentId?: string;
      })
    : {};
  const ref = (params.get("ref") ?? body.ref ?? "").replace(
    /^.*\/app\/items\//,
    "",
  );
  if (!lookup(ref)) return missing();
  if (path === "/resolve" && method === "GET")
    return json(200, { item: lookup(ref) });
  if (path === "/comments" && method === "GET") return json(200, page(ref));
  const text = body.body?.trim() ?? "";
  if (method !== "DELETE" && (!text || text.length > COMMENT_MAX))
    return json(422, {
      error: {
        code: "invalid_value",
        message: text
          ? `A comment is at most ${COMMENT_MAX} characters.`
          : "A comment cannot be empty.",
      },
    });
  const list = (comments[ref] ??= []);
  if (path === "/comments" && method === "POST") {
    const made = comment(
      ref,
      `cm_${++counter}`,
      ME,
      text,
      0,
      body.parentId ?? null,
    );
    made.createdAt = new Date().toISOString();
    list.push(made);
    return json(201, { comment: made });
  }
  const target = list.find(
    (c) => c.id === decodeURIComponent(path.slice("/comments/".length)),
  );
  if (!target || !target.can.edit) return missing();
  if (method === "PATCH") {
    target.body = text;
    target.editedAt = new Date().toISOString();
    return json(200, { comment: target });
  }
  if (method === "DELETE") {
    if (list.some((c) => c.parentId === target.id)) {
      target.removed = true;
      target.body = "";
    } else list.splice(list.indexOf(target), 1);
    return json(200, { id: target.id, removed: true });
  }
  return missing();
}

export function installSampleItems(): void {
  if (installed || typeof window === "undefined") return;
  installed = true;
  const original = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = new URL(
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.href
          : input.url,
      window.location.origin,
    );
    if (!url.pathname.startsWith("/api/items")) return original(input, init);
    return answer(
      (init?.method ?? "GET").toUpperCase(),
      url.pathname.slice("/api/items".length),
      url.searchParams,
      init,
    );
  };
}
