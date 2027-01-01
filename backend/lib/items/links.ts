/**
 * The permanent link and the parent of every item the API reads : each item in a
 * GET answer carries `url` (its permanent link) and `parent` (`{ ref, url }`, where it lives today). One place adds them, so the
 * console API, the public API, the CLI and MCP all show the same fields. The parent comes from ids already in the answer; it is
 * never looked up again, so a link field costs no query.
 */
import { createMiddleware } from "hono/factory";

import { APP_URL } from "@/lib/brand";
import { ITEM_PATH, itemUrl, refString } from "@/lib/items/refs";
import type { ItemKind } from "@/lib/items/refs";

import type { ApiEnv } from "../api/route";
import { jsonBody } from "../json-body";

type Obj = Record<string, unknown>;
export type LinkParent = { ref: string | null; url: string };

const isObj = (v: unknown): v is Obj => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === "string" && v ? v : null);

/** Top-level pages of the console, for items that have no parent item. */
const AREA = {
  agents: `${APP_URL}/agents`,
  "org-chart": `${APP_URL}/org-chart`,
  databases: `${APP_URL}/databases`,
  drive: `${APP_URL}/drive`,
  tasks: `${APP_URL}/tasks`,
  calendar: `${APP_URL}/calendar`,
  inbox: `${APP_URL}/inbox`,
} as const;

const area = (name: keyof typeof AREA): LinkParent => ({ ref: null, url: AREA[name] });
const under = (kind: ItemKind, ...ids: string[]): LinkParent => {
  const ref = refString({ kind, ids });
  return { ref, url: itemUrl(ref) };
};

/** Adds `url` and `parent` to one item when `ids` are known. Never overwrites a field the answer already has. */
function put(item: unknown, ref: string | null, parent: LinkParent | null): void {
  if (!isObj(item) || !ref || !parent) return;
  item.url ??= itemUrl(ref);
  item.parent ??= parent;
}

const each = (v: unknown, fn: (o: Obj) => void): void => {
  if (Array.isArray(v)) {
    for (const o of v) if (isObj(o)) fn(o);
  } else if (isObj(v)) fn(v);
};

type Ctx = { agentId: string | null };

/** Path of an answer (without /v1 or /api) → how to read the items in it. Only GET reads are matched. */
const RULES: { match: RegExp; apply: (m: RegExpMatchArray, body: Obj, ctx: Ctx) => void }[] = [
  {
    match: /^\/agents$/,
    apply: (_m, b) => each(b.agents, (a) => put(a, str(a.id) && `agent/${a.id}`, area("agents"))),
  },
  {
    match: /^\/agents\/[^/]+$/,
    apply: (_m, b) => each(b.agent, (a) => put(a, str(a.id) && `agent/${a.id}`, area("agents"))),
  },
  {
    match: /^\/me$/,
    apply: (_m, b) => each(b.agent, (a) => put(a, str(a.id) && `agent/${a.id}`, area("agents"))),
  },
  {
    match: /^\/teams$/,
    apply: (_m, b) => each(b.teams, (t) => put(t, str(t.id) && `team/${t.id}`, area("org-chart"))),
  },
  {
    match: /^\/teams\/[^/]+$/,
    apply: (_m, b) => each(b.team, (t) => put(t, str(t.id) && `team/${t.id}`, area("org-chart"))),
  },
  {
    match: /^\/databases$/,
    apply: (_m, b) =>
      each(b.databases, (d) => put(d, str(d.id) && `database/${d.id}`, area("databases"))),
  },
  {
    match: /^\/databases\/([^/]+)$/,
    apply: (_m, b) =>
      each(b.database, (d) => put(d, str(d.id) && `database/${d.id}`, area("databases"))),
  },
  {
    match: /^\/databases\/([^/]+)\/tables$/,
    apply: (m, b) =>
      each(b.tables, (t) =>
        put(t, str(t.key) && `table/${m[1]}/${t.key}`, under("database", m[1]!)),
      ),
  },
  {
    match: /^\/databases\/([^/]+)\/tables\/([^/]+)$/,
    apply: (m, b) =>
      each(b.table, (t) =>
        put(t, str(t.key) && `table/${m[1]}/${t.key}`, under("database", m[1]!)),
      ),
  },
  {
    match: /^\/databases\/([^/]+)\/tables\/([^/]+)\/rows$/,
    apply: (m, b) =>
      each(b.rows, (r) =>
        put(r, str(r.id) && `row/${m[1]}/${m[2]}/${r.id}`, under("table", m[1]!, m[2]!)),
      ),
  },
  {
    match: /^\/databases\/([^/]+)\/tables\/([^/]+)\/rows\/([^/]+)$/,
    apply: (m, b) =>
      each(b.row, (r) =>
        put(r, str(r.id) && `row/${m[1]}/${m[2]}/${r.id}`, under("table", m[1]!, m[2]!)),
      ),
  },
  {
    match: /^\/drives$/,
    apply: (_m, b) => each(b.drives, (d) => put(d, str(d.id) && `drive/${d.id}`, area("drive"))),
  },
  {
    match: /^\/drives\/([^/]+)$/,
    apply: (_m, b) => each(b.drive, (d) => put(d, str(d.id) && `drive/${d.id}`, area("drive"))),
  },
  {
    match: /^\/drives\/([^/]+)\/(nodes|files\/[^/]+)$/,
    apply: (m, b) => {
      const node = (n: Obj): void => {
        const id = str(n.id);
        const kind = n.kind === "folder" ? "folder" : "file";
        const parentId = str(n.parentId);
        put(n, id && `${kind}/${id}`, parentId ? under("folder", parentId) : under("drive", m[1]!));
      };
      each(b.items, node);
      each(b.path, node);
      each(b.folder, node);
      each(b.node, node);
    },
  },
  {
    match: /^\/tasks\/lists$/,
    apply: (_m, b) => each(b.lists, (l) => put(l, str(l.id) && `list/${l.id}`, area("tasks"))),
  },
  {
    match: /^\/tasks\/lists\/[^/]+$/,
    apply: (_m, b) => each(b.list, (l) => put(l, str(l.id) && `list/${l.id}`, area("tasks"))),
  },
  {
    match: /^\/tasks(\/[^/]+)?$/,
    apply: (m, b) => {
      if (m[1] === "/lists") return;
      const task = (t: Obj): void =>
        put(
          t,
          str(t.id) && `task/${t.id}`,
          isObj(t.list) && str(t.list.id) ? under("list", t.list.id as string) : area("tasks"),
        );
      each(b.tasks, task);
      each(b.task, task);
    },
  },
  {
    match: /^\/calendar\/events(\/[^/]+)?$/,
    apply: (_m, b, ctx) => {
      const event = (e: Obj): void =>
        put(
          e,
          str(e.id) && `event/${e.id}`,
          isObj(e.organizer) && str(e.organizer.id)
            ? under("calendar", e.organizer.id as string)
            : ctx.agentId
              ? under("calendar", ctx.agentId)
              : area("calendar"),
        );
      each(b.events, event);
      each(b.event, event);
    },
  },
  {
    match: /^\/me\/threads$/,
    apply: (_m, b, ctx) =>
      each(b.threads, (t) =>
        put(
          t,
          str(t.id) && `thread/${t.id}`,
          ctx.agentId ? under("inbox", ctx.agentId) : area("inbox"),
        ),
      ),
  },
  {
    match: /^\/me\/(messages|threads\/[^/]+)$/,
    apply: (_m, b, ctx) => {
      each(b.thread, (t) =>
        put(
          t,
          str(t.id) && `thread/${t.id}`,
          ctx.agentId ? under("inbox", ctx.agentId) : area("inbox"),
        ),
      );
      const message = (x: Obj): void =>
        put(
          x,
          str(x.id) && `message/${x.id}`,
          str(x.threadId)
            ? under("thread", x.threadId as string)
            : ctx.agentId
              ? under("inbox", ctx.agentId)
              : area("inbox"),
        );
      each(b.messages, message);
      each(b.message, message);
    },
  },
  {
    match: /^\/me\/messages\/[^/]+$/,
    apply: (_m, b, ctx) =>
      each(b.message, (x) =>
        put(
          x,
          str(x.id) && `message/${x.id}`,
          str(x.threadId)
            ? under("thread", x.threadId as string)
            : ctx.agentId
              ? under("inbox", ctx.agentId)
              : area("inbox"),
        ),
      ),
  },
];

/** Adds the link fields to a parsed GET answer. Returns the same object. */
export function addLinks(path: string, body: unknown, ctx: Ctx): unknown {
  if (!isObj(body)) return body;
  const tail = path.replace(/^\/(v1|api)(?=\/)/, "").replace(/\/+$/, "");
  for (const rule of RULES) {
    const m = tail.match(rule.match);
    if (m) {
      rule.apply(m, body, ctx);
      break;
    }
  }
  return body;
}

/** Mounted on every feature route: reads a successful JSON answer and adds `url` and `parent` to the items in it. */
export const linkResponses = createMiddleware<ApiEnv>(async (c, next) => {
  await next();
  if (c.req.method !== "GET" || c.res.status !== 200) return;
  if (!c.res.headers.get("content-type")?.includes("application/json")) return;
  if (c.req.path.includes(ITEM_PATH) || c.req.path.includes("/items/")) return;
  const body = await jsonBody(c.res.clone());
  if (!isObj(body)) return;
  addLinks(c.req.path, body, { agentId: c.var.actor?.readAgentId ?? c.var.actor?.agentId ?? null });
  const headers = new Headers(c.res.headers);
  headers.delete("content-length");
  c.res = new Response(JSON.stringify(body), { status: 200, headers });
});
