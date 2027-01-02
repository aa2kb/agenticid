import { APP_URL } from "@/lib/brand";
import { isRecord } from "@/lib/is-record";
import type { ItemKind } from "@/lib/items/item-kinds";
import { itemRef } from "@/lib/items/item-ref";
import { itemUrl } from "@/lib/items/item-url";
import { refString } from "@/lib/items/ref-string";

import type { Area } from "./item";

export type LinkParent = { ref: string | null; url: string };
export type ItemLink = { ref: string; parent: LinkParent };
/** What the address of an answer and its caller say about the items in it. */
export type LinkPlace = { ids: readonly string[]; agentId: string | null };
type LinkOf = (item: Readonly<Record<string, unknown>>, place: LinkPlace) => ItemLink | null;
type LinkRule = { match: RegExp; fields: Readonly<Record<string, LinkOf>> };

const textOf = (value: unknown): string => (typeof value === "string" ? value : "");
const idIn = (value: unknown): string => (isRecord(value) ? textOf(value.id) : "");

/** A top-level page of the console, for items that have no parent item. */
const area = (name: Area): LinkParent => ({ ref: null, url: `${APP_URL}/${name}` });

const under = (kind: ItemKind, ...ids: string[]): LinkParent => {
  const ref = refString(itemRef(kind, ...ids));
  return { ref, url: itemUrl(ref) };
};

/** An item of a kind that lives directly on a page of the console. */
const inArea =
  (kind: ItemKind, name: Area): LinkOf =>
  ({ id }) =>
    textOf(id) ? { ref: `${kind}/${textOf(id)}`, parent: area(name) } : null;

const tableLink: LinkOf = ({ key }, { ids: [databaseId = ""] }) =>
  textOf(key)
    ? { ref: `table/${databaseId}/${textOf(key)}`, parent: under("database", databaseId) }
    : null;

const rowLink: LinkOf = ({ id }, { ids: [databaseId = "", tableKey = ""] }) =>
  textOf(id)
    ? {
        ref: `row/${databaseId}/${tableKey}/${textOf(id)}`,
        parent: under("table", databaseId, tableKey),
      }
    : null;

const nodeLink: LinkOf = ({ id, kind, parentId }, { ids: [driveId = ""] }) => {
  const folderId = textOf(parentId);
  const parent = folderId ? under("folder", folderId) : under("drive", driveId);
  return textOf(id) ? { ref: `${kind === "folder" ? kind : "file"}/${textOf(id)}`, parent } : null;
};

const taskLink: LinkOf = ({ id, list }) => {
  const parent = idIn(list) ? under("list", idIn(list)) : area("tasks");
  return textOf(id) ? { ref: `task/${textOf(id)}`, parent } : null;
};

const eventLink: LinkOf = ({ id, organizer }, { agentId }) => {
  const ownerId = idIn(organizer) || agentId;
  const parent = ownerId ? under("calendar", ownerId) : area("calendar");
  return textOf(id) ? { ref: `event/${textOf(id)}`, parent } : null;
};

const inboxOf = ({ agentId }: LinkPlace): LinkParent =>
  agentId ? under("inbox", agentId) : area("inbox");

const threadLink: LinkOf = ({ id }, place) =>
  textOf(id) ? { ref: `thread/${textOf(id)}`, parent: inboxOf(place) } : null;

const messageLink: LinkOf = ({ id, threadId }, place) => {
  const parent = textOf(threadId) ? under("thread", textOf(threadId)) : inboxOf(place);
  return textOf(id) ? { ref: `message/${textOf(id)}`, parent } : null;
};

const agentLink = inArea("agent", "agents");
const teamLink = inArea("team", "org-chart");
const databaseLink = inArea("database", "databases");
const driveLink = inArea("drive", "drive");
const listLink = inArea("list", "tasks");

/** The address of an answer (without /v1 or /api) → how to link the items in its fields. The first rule that matches is used. */
export const LINK_RULES: readonly LinkRule[] = [
  { match: /^\/agents$/, fields: { agents: agentLink } },
  { match: /^\/agents\/[^/]+$/, fields: { agent: agentLink } },
  { match: /^\/me$/, fields: { agent: agentLink } },
  { match: /^\/teams$/, fields: { teams: teamLink } },
  { match: /^\/teams\/[^/]+$/, fields: { team: teamLink } },
  { match: /^\/databases$/, fields: { databases: databaseLink } },
  { match: /^\/databases\/[^/]+$/, fields: { database: databaseLink } },
  { match: /^\/databases\/([^/]+)\/tables$/, fields: { tables: tableLink } },
  { match: /^\/databases\/([^/]+)\/tables\/[^/]+$/, fields: { table: tableLink } },
  { match: /^\/databases\/([^/]+)\/tables\/([^/]+)\/rows$/, fields: { rows: rowLink } },
  { match: /^\/databases\/([^/]+)\/tables\/([^/]+)\/rows\/[^/]+$/, fields: { row: rowLink } },
  { match: /^\/drives$/, fields: { drives: driveLink } },
  { match: /^\/drives\/[^/]+$/, fields: { drive: driveLink } },
  {
    match: /^\/drives\/([^/]+)\/(?:nodes|files\/[^/]+)$/,
    fields: { items: nodeLink, path: nodeLink, folder: nodeLink, node: nodeLink },
  },
  { match: /^\/tasks\/lists$/, fields: { lists: listLink } },
  { match: /^\/tasks\/lists\/[^/]+$/, fields: { list: listLink } },
  { match: /^\/tasks(?:\/[^/]+)?$/, fields: { tasks: taskLink, task: taskLink } },
  { match: /^\/calendar\/events(?:\/[^/]+)?$/, fields: { events: eventLink, event: eventLink } },
  { match: /^\/me\/threads$/, fields: { threads: threadLink } },
  {
    match: /^\/me\/(?:messages|threads\/[^/]+)$/,
    fields: { thread: threadLink, messages: messageLink, message: messageLink },
  },
  { match: /^\/me\/messages\/[^/]+$/, fields: { message: messageLink } },
];
