/**
 * Opens an item by its ref: its title, details, current parent and breadcrumbs, and what the asker may do with its
 * discussion. Every kind goes through the access check its own area already has; a missing item and an item the asker may
 * not open give the same 404, and the answer names no parent the asker cannot open. The parent is read from today's data,
 * so a rename or a move never breaks a link.
 */
import {
  agents,
  calendarEvents,
  calendarGuests,
  driveNodes,
  mailboxes,
  messages,
  taskLists,
  tasks,
} from "@schema";
import { and, asc, eq, or } from "void/db";

import { displayValue } from "@/lib/databases/fields";
import { itemPath, itemRef, itemUrl, KIND_LABEL, refString } from "@/lib/items/refs";
import type { ItemKind, ItemRef } from "@/lib/items/refs";
import { db } from "@/server/database";

import { getAgentByRef } from "../agents/read";
import { notFound } from "../api/problem";
import { can as dbCan } from "../databases/access";
import { getTable } from "../databases/catalog";
import { databaseInfo } from "../databases/databases";
import { rowsForItems } from "../databases/rows";
import { can as driveCan, driveInfo } from "../drive/drives";
import { nodeWithDrive } from "../drive/nodes";
import { listVisibleTo } from "../planning/tasks";
import { searchableFields } from "../search/indexes";
import { agentsById } from "../teams/model";
import { getTeam } from "../teams/teams";
import { isMissing, viaAgents } from "./context";
import type { ItemContext } from "./context";

export type Crumb = { label: string; path: string; ref: string | null };
export type Detail = { label: string; value: string };
export type Area = "agents" | "org-chart" | "databases" | "drive" | "tasks" | "calendar" | "inbox";

export type ResolvedItem = {
  ref: string;
  kind: ItemKind;
  /** The last id of the ref. */
  id: string;
  title: string;
  /** One line under the title: the type and where it lives. */
  subtitle: string;
  /** What kind of item, for the badge: "Database row". */
  typeLabel: string;
  url: string;
  path: string;
  /** The console area that owns it (the sidebar highlights it). */
  area: Area;
  /** The same record in its own screen, when that screen can open it. */
  nativePath: string | null;
  parent: Crumb;
  breadcrumbs: Crumb[];
  details: Detail[];
  chips: Detail[];
  access: { read: true; comment: boolean };
};

type Resolved = Omit<
  ResolvedItem,
  "ref" | "kind" | "id" | "url" | "path" | "typeLabel" | "access"
> & {
  comment: boolean;
  /** The text a search may show for this item right now, built from the fields that are allowed to be matched (rows only). */
  text?: string | undefined;
  rowUpdatedAt?: number | undefined;
};

const AREAS: Record<Area, Crumb> = {
  agents: { label: "Agents", path: "/agents", ref: null },
  "org-chart": { label: "Org chart", path: "/org-chart", ref: null },
  databases: { label: "Databases", path: "/databases", ref: null },
  drive: { label: "Drive", path: "/drive", ref: null },
  tasks: { label: "Tasks", path: "/tasks", ref: null },
  calendar: { label: "Calendar", path: "/calendar", ref: null },
  inbox: { label: "Inbox", path: "/inbox", ref: null },
};

const crumb = (label: string, ref: ItemRef): Crumb => ({
  label,
  path: itemPath(ref),
  ref: refString(ref),
});
const when = (ms: number | Date | string) =>
  `${new Date(ms).toISOString().replace("T", " ").slice(0, 16)} UTC`;
const query = (pairs: Record<string, string | null | undefined>) => {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(pairs)) if (v) q.set(k, v);
  const text = q.toString();
  return text ? `?${text}` : "";
};

const slugOf = async (workspaceId: string, agentId: string | null) =>
  agentId ? ((await agentsById(workspaceId, [agentId])).get(agentId)?.slug ?? null) : null;
const nameOf = async (workspaceId: string, agentId: string) =>
  (await agentsById(workspaceId, [agentId])).get(agentId)?.displayName ?? "Unknown agent";

// --- Each kind ---------------------------------------------------------------------------------------------------------

async function agentItem(
  ctx: ItemContext,
  id: string,
): Promise<{ resolved: Resolved; canonical: string }> {
  const a = await getAgentByRef(ctx, id);
  const resolved: Resolved = {
    title: a.displayName,
    subtitle: [a.title, a.team].filter(Boolean).join(" · ") || "AI agent",
    area: "agents",
    nativePath: `/agents/${a.slug}`,
    parent: AREAS.agents,
    breadcrumbs: [AREAS.agents],
    details: [
      { label: "Address", value: a.address ?? "No mailbox" },
      ...(a.title ? [{ label: "Title", value: a.title }] : []),
      ...(a.team ? [{ label: "Team", value: a.team }] : []),
      { label: "Status", value: a.status },
    ],
    chips: [{ label: "agent", value: a.slug }],
    comment: true,
  };
  return { resolved, canonical: a.id };
}

async function teamItem(ctx: ItemContext, id: string): Promise<Resolved> {
  const t = await getTeam(ctx.caller, id);
  return {
    title: t.name,
    subtitle: t.description || "Team",
    area: "org-chart",
    nativePath: "/org-chart",
    parent: AREAS["org-chart"],
    breadcrumbs: [AREAS["org-chart"]],
    details: [
      { label: "Members", value: String(t.memberCount) },
      ...(t.owner ? [{ label: "Owner", value: t.owner.name }] : []),
      { label: "Status", value: t.status },
      { label: "Created", value: when(t.createdAt) },
    ],
    chips: [{ label: "team", value: t.name }],
    comment: true,
  };
}

const databaseCrumbs = (databaseId: string, name: string): Crumb[] => [
  AREAS.databases,
  crumb(name, itemRef("database", databaseId)),
];

async function databaseItem(ctx: ItemContext, id: string): Promise<Resolved> {
  const { value: d, agentId } = await viaAgents(ctx, (who) => databaseInfo(who, id));
  const slug = await slugOf(ctx.workspaceId, agentId);
  return {
    title: d.name,
    subtitle:
      d.description ||
      (d.scope.type === "team"
        ? `Team database · ${d.scope.teamName ?? ""}`.trim()
        : "Personal database"),
    area: "databases",
    nativePath: `/databases${query({ agent: slug, database: d.id })}`,
    parent: AREAS.databases,
    breadcrumbs: [AREAS.databases],
    details: [
      { label: "Your role", value: d.role },
      {
        label: "Scope",
        value: d.scope.type === "team" ? `Team: ${d.scope.teamName ?? ""}` : "Personal",
      },
      { label: "Storage", value: d.storage },
      { label: "Created by", value: d.creator.name },
      { label: "Created", value: when(d.createdAt) },
    ],
    chips: [{ label: "database", value: d.name }],
    comment: dbCan.comment(d.role),
  };
}

async function tableItem(ctx: ItemContext, databaseId: string, key: string): Promise<Resolved> {
  const { value, agentId } = await viaAgents(ctx, async (who) => ({
    d: await databaseInfo(who, databaseId),
    t: await getTable(who, databaseId, key),
  }));
  const { d, t } = value;
  const slug = await slugOf(ctx.workspaceId, agentId);
  const fields = t.fields.filter((f) => !f.archived);
  return {
    title: t.label,
    subtitle: `Table in ${d.name}`,
    area: "databases",
    nativePath: `/databases${query({ agent: slug, database: d.id, table: t.key })}`,
    parent: crumb(d.name, itemRef("database", d.id)),
    breadcrumbs: databaseCrumbs(d.id, d.name),
    details: [
      { label: "Fields", value: String(fields.length) },
      { label: "Field names", value: fields.map((f) => f.label).join(", ") || "None" },
      { label: "Your role", value: d.role },
    ],
    chips: [{ label: "database", value: d.name }],
    comment: dbCan.comment(d.role),
  };
}

async function openRows(ctx: ItemContext, databaseId: string, key: string, ids: string[]) {
  const { value, agentId } = await viaAgents(ctx, (who) => rowsForItems(who, databaseId, key, ids));
  return { ...value, slug: await slugOf(ctx.workspaceId, agentId) };
}

type ReadRows = (databaseId: string, key: string, rowId: string) => ReturnType<typeof openRows>;

async function rowItem(
  read: ReadRows,
  databaseId: string,
  key: string,
  rowId: string,
): Promise<Resolved> {
  const { d, t, rows, slug } = await read(databaseId, key, rowId);
  const r = rows.get(rowId);
  if (!r) throw notFound();
  const fields = t.fields.filter((f) => !f.archived);
  const shown = (f: (typeof fields)[number]) =>
    displayValue({ type: f.type, settings: f.settings }, r.data[f.key] ?? null);
  const primary = fields.map(shown).find((v) => v.trim()) ?? r.id;
  return {
    title: primary,
    subtitle: `Row in ${t.label}`,
    rowUpdatedAt: r.updatedAt,
    area: "databases",
    nativePath: `/databases${query({ agent: slug, database: d.id, table: t.key, row: r.id })}`,
    parent: crumb(t.label, itemRef("table", d.id, t.key)),
    breadcrumbs: [...databaseCrumbs(d.id, d.name), crumb(t.label, itemRef("table", d.id, t.key))],
    details: [
      ...fields.map((f) => ({ label: f.label, value: shown(f) || "—" })),
      { label: "Last updated", value: when(r.updatedAt) },
    ],
    chips: [
      { label: "table", value: t.label },
      { label: "database", value: d.name },
    ],
    comment: dbCan.comment(d.role),
    // An archived row opens by its link but is not a search result: no text, so search skips it.
    text:
      r.archivedAt === null
        ? searchableFields({ fields })
            .map((f) => shown(f))
            .filter((v) => v.trim())
            .join(" · ")
        : undefined,
  };
}

async function driveItem(ctx: ItemContext, id: string): Promise<Resolved> {
  const { value: d, agentId } = await viaAgents(ctx, (who) => driveInfo(who, id));
  const slug = await slugOf(ctx.workspaceId, agentId);
  return {
    title: d.name,
    subtitle: d.kind === "private" ? "Private drive" : "Shared drive",
    area: "drive",
    nativePath: `/drive${query({ agent: slug })}`,
    parent: AREAS.drive,
    breadcrumbs: [AREAS.drive],
    details: [
      { label: "Your role", value: d.role },
      { label: "Owner", value: d.owner.name },
      { label: "Created", value: when(d.createdAt) },
    ],
    chips: [{ label: "drive", value: d.name }],
    comment: driveCan.write(d.role),
  };
}

type NodeLite = {
  id: string;
  name: string;
  parentId: string;
  kind: "folder" | "file";
  driveId: string;
};

async function nodeOf(workspaceId: string, id: string): Promise<NodeLite> {
  const [n] = await db
    .select({
      id: driveNodes.id,
      name: driveNodes.name,
      parentId: driveNodes.parentId,
      kind: driveNodes.kind,
      driveId: driveNodes.driveId,
    })
    .from(driveNodes)
    .where(and(eq(driveNodes.workspaceId, workspaceId), eq(driveNodes.id, id)))
    .limit(1);
  if (!n) throw notFound();
  return n;
}

async function nodeItem(ctx: ItemContext, kind: "folder" | "file", id: string): Promise<Resolved> {
  const node = await nodeOf(ctx.workspaceId, id);
  if (node.kind !== kind) throw notFound();
  // The asker must open the drive and the node first; only then are the folders above named.
  const { value: info, agentId } = await viaAgents(ctx, (who) =>
    nodeWithDrive(who, node.driveId, id),
  );
  const slug = await slugOf(ctx.workspaceId, agentId);
  const above: NodeLite[] = [];
  for (let at = node.parentId, guard = 0; at && guard < 40; guard++) {
    const p = await nodeOf(ctx.workspaceId, at).catch(() => null);
    if (!p || p.driveId !== node.driveId) break;
    above.unshift(p);
    at = p.parentId;
  }
  const driveCrumb = crumb(info.d.name, itemRef("drive", info.d.id));
  const chain = [driveCrumb, ...above.map((p) => crumb(p.name, itemRef("folder", p.id)))];
  const n = info.n;
  return {
    title: n.name,
    subtitle: `${kind === "folder" ? "Folder" : "File"} in ${above.at(-1)?.name ?? info.d.name}`,
    area: "drive",
    nativePath: `/drive${query({ agent: slug })}`,
    parent: chain.at(-1)!,
    breadcrumbs: [AREAS.drive, ...chain],
    details: [
      ...(kind === "file"
        ? [
            { label: "Type", value: n.contentType || "Unknown" },
            { label: "Size", value: `${n.size ?? 0} bytes` },
          ]
        : []),
      { label: "Drive", value: info.d.name },
      { label: "Added by", value: n.createdBy },
      { label: "Updated", value: when(n.updatedAt) },
    ],
    chips: [{ label: "drive", value: info.d.name }],
    comment: driveCan.write(info.d.role),
  };
}

const planner = (ctx: ItemContext) => ctx.caller.admin || ctx.caller.readAll;

async function listRow(ctx: ItemContext, id: string) {
  const [row] = await db
    .select()
    .from(taskLists)
    .where(and(eq(taskLists.workspaceId, ctx.workspaceId), eq(taskLists.id, id)))
    .limit(1);
  if (!row || !(await listVisibleTo(ctx.caller, [row])).has(row.id)) throw notFound();
  return row;
}

/** What may change a list or an event: a workspace admin, or an agent that is party to it (the checks above already hold). */
const mayChange = (ctx: ItemContext) =>
  ctx.caller.admin || (ctx.caller.agentId !== null && !ctx.console);

async function listItem(ctx: ItemContext, id: string): Promise<Resolved> {
  const row = await listRow(ctx, id);
  const taskRows = await db
    .select({ status: tasks.status })
    .from(tasks)
    .where(and(eq(tasks.workspaceId, ctx.workspaceId), eq(tasks.listId, id)));
  const owner = await nameOf(ctx.workspaceId, row.ownerAgentId);
  const slug = await slugOf(ctx.workspaceId, row.teamId ? ctx.caller.agentId : row.ownerAgentId);
  return {
    title: row.name,
    subtitle: row.teamId ? "Shared task list" : `${owner}'s task list`,
    area: "tasks",
    nativePath: `/tasks${query({ agent: slug, list: id })}`,
    parent: AREAS.tasks,
    breadcrumbs: [AREAS.tasks],
    details: [
      { label: "Access", value: row.teamId ? "Shared with a team" : "Personal" },
      { label: "Open tasks", value: String(taskRows.filter((t) => t.status !== "done").length) },
      { label: "All tasks", value: String(taskRows.length) },
      { label: "Owner", value: owner },
    ],
    chips: [{ label: "list", value: row.name }],
    comment: mayChange(ctx),
  };
}

async function taskItem(ctx: ItemContext, id: string): Promise<Resolved> {
  const [t] = await db
    .select()
    .from(tasks)
    .where(and(eq(tasks.workspaceId, ctx.workspaceId), eq(tasks.id, id)))
    .limit(1);
  if (!t) throw notFound();
  const list = await listRow(ctx, t.listId);
  const assignee = t.assigneeAgentId
    ? await nameOf(ctx.workspaceId, t.assigneeAgentId)
    : "Unassigned";
  const slug = await slugOf(ctx.workspaceId, list.teamId ? ctx.caller.agentId : list.ownerAgentId);
  return {
    title: t.title,
    subtitle: `Task in ${list.name}`,
    area: "tasks",
    nativePath: `/tasks${query({ agent: slug, list: list.id, task: t.id })}`,
    parent: crumb(list.name, itemRef("list", list.id)),
    breadcrumbs: [AREAS.tasks, crumb(list.name, itemRef("list", list.id))],
    details: [
      { label: "Status", value: t.status.replace("_", " ") },
      { label: "Priority", value: t.priority },
      { label: "Due", value: t.dueDate ?? "No due date" },
      { label: "Assignee", value: assignee },
      ...(t.notes ? [{ label: "Notes", value: t.notes }] : []),
    ],
    chips: [{ label: "list", value: list.name }],
    comment: mayChange(ctx),
  };
}

async function agentRowFor(ctx: ItemContext, ref: string) {
  const [a] = await db
    .select({ id: agents.id, slug: agents.slug, name: agents.displayName })
    .from(agents)
    .where(
      and(eq(agents.workspaceId, ctx.workspaceId), or(eq(agents.id, ref), eq(agents.slug, ref))),
    )
    .limit(1);
  if (!a) throw notFound();
  return a;
}

async function calendarItem(
  ctx: ItemContext,
  ref: string,
): Promise<{ resolved: Resolved; canonical: string }> {
  const a = await agentRowFor(ctx, ref);
  if (!(planner(ctx) || ctx.caller.agentId === a.id)) throw notFound();
  return {
    canonical: a.id,
    resolved: {
      title: `${a.name}'s calendar`,
      subtitle: "Calendar",
      area: "calendar",
      nativePath: `/calendar${query({ agent: a.slug })}`,
      parent: AREAS.calendar,
      breadcrumbs: [AREAS.calendar],
      details: [{ label: "Agent", value: a.name }],
      chips: [{ label: "agent", value: a.slug }],
      comment: ctx.caller.admin || ctx.caller.agentId === a.id,
    },
  };
}

async function eventItem(ctx: ItemContext, id: string): Promise<Resolved> {
  const [e] = await db
    .select()
    .from(calendarEvents)
    .where(and(eq(calendarEvents.workspaceId, ctx.workspaceId), eq(calendarEvents.id, id)))
    .limit(1);
  if (!e) throw notFound();
  const guests = await db
    .select({ agentId: calendarGuests.agentId, email: calendarGuests.email })
    .from(calendarGuests)
    .where(and(eq(calendarGuests.workspaceId, ctx.workspaceId), eq(calendarGuests.eventId, id)));
  const me = ctx.caller.agentId;
  const party = Boolean(me) && (e.ownerAgentId === me || guests.some((g) => g.agentId === me));
  if (!planner(ctx) && !party) throw notFound();
  const owner = await agentRowFor(ctx, e.ownerAgentId);
  return {
    title: e.title,
    subtitle: `Event on ${owner.name}'s calendar`,
    area: "calendar",
    nativePath: `/calendar${query({ agent: owner.slug })}`,
    parent: crumb(`${owner.name}'s calendar`, itemRef("calendar", owner.id)),
    breadcrumbs: [AREAS.calendar, crumb(`${owner.name}'s calendar`, itemRef("calendar", owner.id))],
    details: [
      {
        label: "When",
        value: e.allDay
          ? `${when(e.startsAt).slice(0, 10)} (all day)`
          : `${when(e.startsAt)} to ${when(e.endsAt)}`,
      },
      ...(e.location ? [{ label: "Where", value: e.location }] : []),
      { label: "Organizer", value: owner.name },
      { label: "Repeats", value: e.repeat },
      { label: "Guests", value: String(guests.length) },
      ...(e.notes ? [{ label: "Notes", value: e.notes }] : []),
    ],
    chips: [{ label: "calendar", value: owner.name }],
    comment: ctx.caller.admin || party,
  };
}

/** Mail: the read subject defaults to the calling agent; the console reads the workspace's mail like the Inbox does. */
const mailScope = (ctx: ItemContext) =>
  ctx.console
    ? eq(messages.workspaceId, ctx.workspaceId)
    : and(
        eq(messages.workspaceId, ctx.workspaceId),
        eq(messages.agentId, ctx.agentId ?? ctx.me.id),
      );

async function inboxItem(
  ctx: ItemContext,
  ref: string,
): Promise<{ resolved: Resolved; canonical: string }> {
  const a = await agentRowFor(ctx, ref);
  if (!ctx.console && a.id !== (ctx.agentId ?? ctx.me.id)) throw notFound();
  const [box] = await db
    .select({ address: mailboxes.address })
    .from(mailboxes)
    .where(and(eq(mailboxes.workspaceId, ctx.workspaceId), eq(mailboxes.agentId, a.id)))
    .limit(1);
  return {
    canonical: a.id,
    resolved: {
      title: `${a.name}'s inbox`,
      subtitle: box?.address ?? "Inbox",
      area: "inbox",
      nativePath: `/inbox${query({ agent: a.slug })}`,
      parent: AREAS.inbox,
      breadcrumbs: [AREAS.inbox],
      details: [
        { label: "Address", value: box?.address ?? "No mailbox" },
        { label: "Agent", value: a.name },
      ],
      chips: [{ label: "agent", value: a.slug }],
      comment: true,
    },
  };
}

async function threadItem(ctx: ItemContext, id: string): Promise<Resolved> {
  const rows = await db
    .select()
    .from(messages)
    .where(and(mailScope(ctx), or(eq(messages.threadId, id), eq(messages.id, id))))
    .orderBy(asc(messages.receivedAt), asc(messages.id))
    .limit(200);
  const first = rows[0];
  if (!first) throw notFound();
  const owner = await agentRowFor(ctx, first.agentId);
  const inbox = crumb(`${owner.name}'s inbox`, itemRef("inbox", owner.id));
  return {
    title: first.subject || "(no subject)",
    subtitle: `Email thread in ${owner.name}'s inbox`,
    area: "inbox",
    nativePath: `/inbox${query({ agent: owner.slug, message: first.id })}`,
    parent: inbox,
    breadcrumbs: [AREAS.inbox, inbox],
    details: [
      { label: "Messages", value: String(rows.length) },
      {
        label: "Started by",
        value: first.fromName ? `${first.fromName} <${first.fromAddress}>` : first.fromAddress,
      },
      { label: "Latest", value: when(rows.at(-1)!.receivedAt) },
    ],
    chips: [{ label: "inbox", value: owner.name }],
    comment: true,
  };
}

async function messageItem(ctx: ItemContext, id: string): Promise<Resolved> {
  const [m] = await db
    .select()
    .from(messages)
    .where(and(mailScope(ctx), eq(messages.id, id)))
    .limit(1);
  if (!m) throw notFound();
  const owner = await agentRowFor(ctx, m.agentId);
  const threadId = m.threadId || m.id;
  const thread = crumb(m.subject || "(no subject)", itemRef("thread", threadId));
  return {
    title: m.subject || "(no subject)",
    subtitle: `${m.direction === "out" ? "Sent" : "Received"} email in ${owner.name}'s inbox`,
    area: "inbox",
    nativePath: `/inbox${query({ agent: owner.slug, message: m.id })}`,
    parent: thread,
    breadcrumbs: [AREAS.inbox, crumb(`${owner.name}'s inbox`, itemRef("inbox", owner.id)), thread],
    details: [
      { label: "From", value: m.fromName ? `${m.fromName} <${m.fromAddress}>` : m.fromAddress },
      { label: m.direction === "out" ? "Sent" : "Received", value: when(m.receivedAt) },
      { label: "Attachments", value: String(m.attachmentCount) },
    ],
    chips: [{ label: "inbox", value: owner.name }],
    comment: true,
  };
}

// --- The entry point ---------------------------------------------------------------------------------------------------

/** The ref as stored for comments: ids only, so an agent slug becomes the agent's id. */
export async function canonicalRef(ctx: ItemContext, ref: ItemRef): Promise<ItemRef> {
  if (ref.kind === "agent" || ref.kind === "calendar" || ref.kind === "inbox") {
    const a = await agentRowFor(ctx, ref.ids[0]!).catch(() => null);
    if (a) return itemRef(ref.kind, a.id);
  }
  return ref;
}

/** Opens an item for the asker, or throws the one 404 for missing, hidden and revoked alike. */
export async function resolveItem(ctx: ItemContext, input: ItemRef): Promise<ResolvedItem> {
  return (await resolveWithText(ctx, input)).item;
}

/** The same, plus the text a search may show for a row (built from its currently searchable fields only). */
export function resolveWithText(ctx: ItemContext, input: ItemRef) {
  return resolve(ctx, input, (databaseId, key, id) => openRows(ctx, databaseId, key, [id]));
}

/** Created after retrieval and discarded after this group. Never reuse pre-search access decisions. */
export function resolveGroup(ctx: ItemContext, refs: ItemRef[]) {
  const tables = new Map<string, ReturnType<typeof openRows>>();
  let candidates: Promise<string[]> | undefined;
  const fresh = { ...ctx, candidates: () => (candidates ??= ctx.candidates()) };
  const read: ReadRows = (databaseId, key, id) => {
    const name = JSON.stringify([databaseId, key]);
    let pending = tables.get(name);
    if (!pending) {
      const ids = refs.flatMap((ref) =>
        ref.kind === "row" && ref.ids[0] === databaseId && ref.ids[1] === key ? [ref.ids[2]!] : [],
      );
      if (!ids.includes(id)) throw notFound();
      pending = openRows(fresh, databaseId, key, ids);
      tables.set(name, pending);
    }
    return pending;
  };
  return (input: ItemRef) => resolve(fresh, input, read);
}

async function resolve(ctx: ItemContext, input: ItemRef, read: ReadRows) {
  try {
    const ref = await canonicalRef(ctx, input);
    const [a, b, c] = ref.ids as [string, string, string];
    const inner: Resolved =
      ref.kind === "agent"
        ? (await agentItem(ctx, a)).resolved
        : ref.kind === "team"
          ? await teamItem(ctx, a)
          : ref.kind === "database"
            ? await databaseItem(ctx, a)
            : ref.kind === "table"
              ? await tableItem(ctx, a, b)
              : ref.kind === "row"
                ? await rowItem(read, a, b, c)
                : ref.kind === "drive"
                  ? await driveItem(ctx, a)
                  : ref.kind === "folder" || ref.kind === "file"
                    ? await nodeItem(ctx, ref.kind, a)
                    : ref.kind === "list"
                      ? await listItem(ctx, a)
                      : ref.kind === "task"
                        ? await taskItem(ctx, a)
                        : ref.kind === "calendar"
                          ? (await calendarItem(ctx, a)).resolved
                          : ref.kind === "event"
                            ? await eventItem(ctx, a)
                            : ref.kind === "inbox"
                              ? (await inboxItem(ctx, a)).resolved
                              : ref.kind === "thread"
                                ? await threadItem(ctx, a)
                                : await messageItem(ctx, a);
    const { comment, text: shown, rowUpdatedAt, ...rest } = inner;
    const text = refString(ref);
    const item: ResolvedItem = {
      ...rest,
      ref: text,
      kind: ref.kind,
      id: ref.ids.at(-1)!,
      typeLabel: KIND_LABEL[ref.kind],
      url: itemUrl(ref),
      path: itemPath(ref),
      breadcrumbs: [...rest.breadcrumbs, { label: rest.title, path: itemPath(ref), ref: text }],
      access: { read: true, comment: comment && (ctx.console || ctx.agentId === ctx.me.id) },
    };
    return { item, text: shown ?? null, rowUpdatedAt };
  } catch (error) {
    if (isMissing(error)) throw notFound();
    throw error;
  }
}
