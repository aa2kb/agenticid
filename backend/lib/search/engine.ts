/**
 * Workspace search , the one function every interface calls.
 *
 * 1. Scope: the server decides what to search from the asker's identity and the scope asked for. A scope the asker cannot open
 *    and one that does not exist give the same 404.
 * 2. Narrowing BEFORE retrieval: only the indexes whose source the asker can currently open are queried (their drives, databases
 *    and the workspace's records); a caller never names an instance.
 * 3. Retrieval: instances are queried in batches of at most 10 (Cloudflare's limit for one native request); the batches are merged
 *    and deduplicated by permanent ref into one ranked list.
 * 4. Re-check AFTER retrieval: every match is opened again with the same resolver as a permanent link (current workspace, item and
 *    field access). A match that does not open is dropped silently, so a revocation or a deletion works on the next query even
 *    while an index is still catching up. Titles, snippets, parents and links come only from that fresh read.
 */
import { agents, databaseInstances, databases, driveNodes, drives, searchEvents } from "@schema";
import { and, desc, eq, inArray, ilike } from "void/db";

import { itemRef, parseRef, refString } from "@/lib/items/refs";
import type { ItemKind, ItemRef } from "@/lib/items/refs";
import { readOnly } from "@/server/cutover";
import { db } from "@/server/database";

import { ApiProblem } from "../api/problem";
import { rolesFor as databaseRoles } from "../databases/access";
import type { Opened } from "../databases/access";
import { rolesFor as driveRoles } from "../drive/drives";
import { newId } from "../ids";
import type { ItemContext } from "../items/context";
import { isMissing } from "../items/context";
import { resolveGroup, resolveWithText } from "../items/resolve";
import { localInstance, searchBackend } from "./backend";
import { currentText } from "./current";
import type { LiveText } from "./current";
import {
  CONNECTED,
  RECORDS,
  recordRevision,
  ensureDriveIndex,
  ensureRecordsIndex,
  ensureTableIndexes,
  registryFor,
  unindexedDrives,
} from "./indexes";
import type { IndexRow } from "./indexes";
import { pagePassage, sectionNode, verifiedSections } from "./pdf-hits";
import type { PdfRange } from "./pdf-sections";
import { excerpt, overlaps, plain } from "./text";
import { MAX_INSTANCES_PER_REQUEST, MAX_RESULTS_PER_REQUEST, MAX_WINDOW } from "./types";
import type { IndexSpec, RawHit, SearchBackend } from "./types";

export const DEFAULT_LIMIT = 20;
export const MAX_LIMIT = 50;
export const QUERY_MAX = 200;

export type SearchRequest = {
  query: string;
  scope?: string | undefined;
  limit?: number | undefined;
  cursor?: string | undefined;
  via: "console" | "api" | "mcp";
};

export type SearchResult = {
  ref: string;
  kind: ItemKind;
  typeLabel: string;
  title: string;
  snippet: string;
  /** Where it lives, outermost first, ending at its parent; only places the asker can open. */
  path: { label: string; ref: string | null; path: string }[];
  /** The ISO time of the item's last change, when known. */
  date: string | null;
  url: string;
  /** The in-app path of the permanent link. */
  link: string;
};

export type SearchPage = {
  query: string;
  scope: { value: string; label: string };
  results: SearchResult[];
  next: string | null;
};

// --- Scopes ------------------------------------------------------------------------------------------------------------------

const AREAS = {
  drive: { label: "Drive", kinds: ["drive", "folder", "file"] },
  inbox: { label: "Inbox", kinds: ["inbox", "thread", "message"] },
  databases: { label: "Databases", kinds: ["database", "table", "row"] },
  tasks: { label: "Tasks", kinds: ["list", "task"] },
  calendar: { label: "Calendar", kinds: ["calendar", "event"] },
  agents: { label: "Agents", kinds: ["agent"] },
} as const satisfies Record<string, { label: string; kinds: readonly ItemKind[] }>;
type AreaKey = keyof typeof AREAS;
const isArea = (v: string): v is AreaKey => Object.hasOwn(AREAS, v);

/** The record kinds each area reads from the workspace index. */
const RECORD_KINDS: Record<AreaKey, string[]> = {
  drive: [],
  inbox: ["message"],
  databases: ["database"],
  tasks: ["task", "list"],
  calendar: ["event"],
  agents: ["agent"],
};

type Scope = {
  value: string;
  label: string;
  /** Which kinds of index to read. */
  drive: boolean;
  records: boolean;
  tables: boolean;
  /** A location: matches must be inside it (checked on the fresh breadcrumbs). */
  inside: string | null;
  /** Only these item kinds (an area), when set. */
  kinds: ReadonlySet<ItemKind> | null;
  recordKinds: string[] | null;
  /** Narrower index choices for a location. */
  driveId?: string | undefined;
  databaseId?: string | undefined;
  tableKey?: string | undefined;
};

const LOCATION_KINDS = new Set<ItemKind>([
  "drive",
  "folder",
  "database",
  "table",
  "list",
  "calendar",
  "inbox",
]);
const scopeNotFound = () => new ApiProblem(404, "scope_not_found", "That location was not found");

async function resolveScope(ctx: ItemContext, raw: string): Promise<Scope> {
  const value = raw.trim().toLowerCase() === "all" || !raw.trim() ? "all" : raw.trim();
  if (value === "all") {
    return {
      value,
      label: "All sources",
      drive: true,
      records: true,
      tables: true,
      inside: null,
      kinds: null,
      recordKinds: null,
    };
  }
  const area = value.toLowerCase();
  if (isArea(area)) {
    return {
      value: area,
      label: AREAS[area].label,
      drive: area === "drive",
      records: RECORD_KINDS[area].length > 0,
      tables: area === "databases",
      inside: null,
      kinds: new Set(AREAS[area].kinds),
      recordKinds: RECORD_KINDS[area].length > 0 ? RECORD_KINDS[area] : null,
    };
  }
  const ref = parseRef(value);
  if (!ref) {
    throw new ApiProblem(
      400,
      "invalid_scope",
      "The scope is all, an area (drive, inbox, databases, tasks, calendar, agents) or the link of a drive, folder, database, table, task list, calendar or inbox",
    );
  }
  if (!LOCATION_KINDS.has(ref.kind)) {
    throw new ApiProblem(
      400,
      "invalid_scope",
      "Search inside a drive, folder, database, table, task list, calendar or inbox",
    );
  }
  let found;
  try {
    found = (await resolveWithText(ctx, ref)).item;
  } catch (error) {
    if (isMissing(error)) throw scopeNotFound();
    throw error;
  }
  const scope: Scope = {
    value: found.ref,
    label: found.title,
    drive: false,
    records: false,
    tables: false,
    inside: found.ref,
    kinds: null,
    recordKinds: null,
  };
  if (found.kind === "drive" || found.kind === "folder") {
    scope.drive = true;
    scope.driveId =
      found.kind === "drive"
        ? found.id
        : found.breadcrumbs.find((c) => c.ref?.startsWith("drive/"))?.ref?.slice(6);
  } else if (found.kind === "database" || found.kind === "table") {
    scope.tables = true;
    scope.databaseId =
      found.kind === "database"
        ? found.id
        : found.breadcrumbs.find((c) => c.ref?.startsWith("database/"))?.ref?.slice(9);
    if (found.kind === "table") scope.tableKey = found.id;
  } else {
    scope.records = true;
    scope.recordKinds =
      found.kind === "list" ? ["task"] : found.kind === "calendar" ? ["event"] : ["message"];
  }
  return scope;
}

/** `in:tasks foo` or `foo in:drive/dr_1`: the typed scope, and the query without it. */
export function splitQuery(text: string): { query: string; typed: string | null } {
  const typed = /(?:^|\s)in:(\S+)/i.exec(text);
  const query = text
    .replaceAll(/(?:^|\s)in:\S+/gi, " ")
    .replaceAll(/\s+/g, " ")
    .trim();
  return { query, typed: typed ? typed[1]! : null };
}

// --- What the asker may search -----------------------------------------------------------------------------------------------

type Eligible = { row: IndexRow };

async function whos(ctx: ItemContext) {
  return (await ctx.candidates()).map((agentId) => ({
    workspaceId: ctx.workspaceId,
    agentId,
    ...(ctx.userId ? { userId: ctx.userId } : {}),
  }));
}

/** The drives the asker may open now: their own private drive and every shared drive they have a role on. */
async function openableDrives(ctx: ItemContext, ids: string[]): Promise<Set<string>> {
  const out = new Set<string>();
  if (ids.length === 0) return out;
  const rows = await db
    .select()
    .from(drives)
    .where(and(eq(drives.workspaceId, ctx.workspaceId), inArray(drives.id, ids)));
  const candidates = await whos(ctx);
  const mine = new Set(candidates.map((w) => w.agentId));
  let pending = rows.filter((d) => {
    if (d.kind === "private") {
      if (mine.has(d.ownerAgentId)) out.add(d.id);
      return false;
    }
    return true;
  });
  for (const who of candidates) {
    if (pending.length === 0) break;
    const roles = await driveRoles(who, pending);
    for (const d of pending) if (roles.has(d.id)) out.add(d.id);
    pending = pending.filter((d) => !out.has(d.id));
  }
  return out;
}

/** The databases the asker may open now (with their opened form, for the table indexes). */
async function openableDatabases(ctx: ItemContext, only?: string) {
  const rows = await db
    .select({ database: databases, instance: databaseInstances })
    .from(databases)
    .innerJoin(
      databaseInstances,
      and(
        eq(databaseInstances.workspaceId, databases.workspaceId),
        eq(databaseInstances.databaseId, databases.id),
      ),
    )
    .where(
      and(
        eq(databases.workspaceId, ctx.workspaceId),
        eq(databases.status, "active"),
        only ? eq(databases.id, only) : undefined,
      ),
    );
  const out = new Map<string, Opened>();
  if (rows.length === 0) return out;
  // Evaluate each agent against all remaining databases in one query, in the same order as viaAgents.
  let pending = rows;
  for (const who of await whos(ctx)) {
    const roles = await databaseRoles(
      who,
      pending.map((row) => row.database),
    );
    for (const row of pending) {
      const role = roles.get(row.database.id);
      if (role) out.set(row.database.id, { ...row, role });
    }
    pending = pending.filter((row) => !out.has(row.database.id));
    if (pending.length === 0) break;
  }
  return out;
}

async function prepareTables(ctx: ItemContext, only?: string) {
  const opened = await openableDatabases(ctx, only);
  // Customer catalogs are independent network reads. Leave capacity for the other sources.
  const values = [...opened.values()];
  for (let i = 0; i < values.length; i += 4) {
    await Promise.all(
      values
        .slice(i, i + 4)
        .map((o) =>
          ensureTableIndexes(o).catch((error) =>
            console.error("Search could not prepare a database's indexes", error),
          ),
        ),
    );
  }
  return opened;
}

async function eligible(ctx: ItemContext, scope: Scope): Promise<Eligible[]> {
  let candidates: Promise<string[]> | undefined;
  const before = { ...ctx, candidates: () => (candidates ??= ctx.candidates()) };
  const [opened, temporary, backend, missing] = await Promise.all([
    scope.tables ? prepareTables(before, scope.databaseId) : new Map<string, Opened>(),
    scope.records ? ensureRecordsIndex(ctx.workspaceId) : undefined,
    searchBackend(ctx.workspaceId),
    scope.drive ? unindexedDrives(ctx.workspaceId) : [],
  ]);
  let registry = await registryFor(ctx.workspaceId);
  // A local backend forgets its instances on a restart, and an index made for the other matcher (a workspace that joined or left
  // connected search) is made again: bring the drive indexes back before they are read.
  const stale = (row: (typeof registry)[number]) =>
    (backend.has && !backend.has(row.instance)) ||
    (row.status !== "ready" && !localInstance().has!(row.instance)) ||
    (backend.connected !== undefined && !row.signature.startsWith(CONNECTED));
  const driveRows = registry.filter(
    (r) => r.kind === "drive" && (!scope.driveId || r.sourceId === scope.driveId),
  );
  // A drive can hold files and have no index: they were stored before search existed, or preparing the index failed at upload.
  const unindexed = missing.filter((id) => !scope.driveId || id === scope.driveId);
  const drivesOk = scope.drive
    ? await openableDrives(before, [...driveRows.map((r) => r.sourceId), ...unindexed])
    : new Set<string>();
  const remade = [...driveRows.filter(stale).map((r) => r.sourceId), ...unindexed].filter((id) =>
    drivesOk.has(id),
  );
  if (remade.length > 0) {
    for (const driveId of remade) {
      await ensureDriveIndex(ctx.workspaceId, driveId).catch((error) =>
        console.error("Search index for a drive was not prepared", error),
      );
    }
    registry = await registryFor(ctx.workspaceId);
  }
  const out: Eligible[] = [];
  if (readOnly() && temporary && !registry.some((r) => r.kind === "records")) {
    out.push({ row: temporary });
  }
  for (const row of registry) {
    if (
      backend.connected &&
      !(row.kind === "records" && backend.records) &&
      !row.signature.startsWith(CONNECTED)
    ) {
      continue;
    }
    if (row.kind === "records" && scope.records) out.push({ row });
    else if (
      row.kind === "drive" &&
      scope.drive &&
      drivesOk.has(row.sourceId) &&
      (!scope.driveId || row.sourceId === scope.driveId)
    ) {
      out.push({ row });
    } else if (row.kind === "table" && scope.tables) {
      const [databaseId, tableKey] = row.sourceId.split("/") as [string, string];
      if (
        opened.has(databaseId) &&
        (!scope.databaseId || scope.databaseId === databaseId) &&
        (!scope.tableKey || scope.tableKey === tableKey)
      ) {
        out.push({ row });
      }
    }
  }
  return out;
}

// --- Matches to permanent refs -----------------------------------------------------------------------------------------------

const RECORD_REF = /^(task|list|event|message|agent|database)__([A-Za-z0-9][A-Za-z0-9_.-]*)\.md$/;

function refOf(index: IndexRow, hit: RawHit): ItemRef | null {
  if (index.kind === "drive") {
    // The object's key in the drive's bucket.
    const m = /^nodes\/([A-Za-z0-9][A-Za-z0-9_-]*)$/.exec(hit.key);
    return m ? itemRef("file", m[1]!) : null;
  }
  if (index.kind === "records") {
    const m = RECORD_REF.exec(hit.key);
    return m ? itemRef(m[1] as ItemKind, m[2]!) : null;
  }
  const [databaseId, tableKey] = index.sourceId.split("/") as [string, string];
  const id = hit.key.replace(/\.md$/, "");
  return /^[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(id) ? itemRef("row", databaseId, tableKey, id) : null;
}

type Candidate = {
  revision?: string | undefined;
  ref: ItemRef;
  text: string;
  score: number;
  at: number | null;
  index: IndexRow;
  key: string;
  pages?: PdfRange | undefined;
};

/** Whether an index's matches come from the configured backend. Until Cloudflare's first sync of it has completed they come from the built-in matcher. */
const served = (row: IndexRow, backend: SearchBackend) =>
  row.status === "ready" &&
  (row.kind === "records" && backend.records
    ? row.signature === RECORDS
    : !backend.connected || row.signature.startsWith(CONNECTED));

/**
 * A bucket source indexes what is IN a file, not the name it has in the drive. So for the drive indexes Cloudflare answers, the
 * app matches the names itself: every word of the query must be in the name. Only drives already found openable are read.
 */
async function nameMatches(
  ctx: ItemContext,
  rows: IndexRow[],
  query: string,
): Promise<{ id: string; name: string; at: number; index: IndexRow }[]> {
  const words = query
    .split(/\s+/)
    .map((w) => w.replaceAll(/[%_]/g, ""))
    .filter((w) => w.length > 1)
    .slice(0, 8);
  if (rows.length === 0 || words.length === 0) return [];
  const byDrive = new Map(rows.map((r) => [r.sourceId, r]));
  const files = await db
    .select()
    .from(driveNodes)
    .where(
      and(
        eq(driveNodes.workspaceId, ctx.workspaceId),
        inArray(driveNodes.driveId, [...byDrive.keys()].slice(0, 90)),
        eq(driveNodes.kind, "file"),
        ...words.map((w) => ilike(driveNodes.name, `%${w}%`)),
      ),
    )
    .orderBy(desc(driveNodes.updatedAt))
    .limit(MAX_RESULTS_PER_REQUEST);
  return files.map((f) => ({
    id: f.id,
    name: f.name,
    at: f.updatedAt.getTime(),
    index: byDrive.get(f.driveId)!,
  }));
}

// The nearest vector to a tracking number or code can be entirely unrelated.
// Keep natural-language questions (even ones containing numbers) semantic.
function literalLookup(query: string): string | null {
  return /\p{N}/u.test(query) && /^[\p{L}\p{M}\p{N}._-]+$/u.test(query)
    ? query.toLowerCase()
    : null;
}

async function retrieve(
  ctx: ItemContext,
  scope: Scope,
  query: string,
  found: Eligible[],
  timing: { aiMs: number },
): Promise<Candidate[]> {
  const backend = await searchBackend(ctx.workspaceId);
  const byInstance = new Map(found.map((e) => [e.row.instance, e.row]));
  // A native record-kind filter only fits an instance that holds records, so those go in batches of their own.
  const nativeKind = scope.recordKinds?.length === 1 ? scope.recordKinds[0]! : undefined;
  const filled = found.filter((e) => served(e.row, backend));
  const filling = found.filter((e) => !served(e.row, backend));
  const batches: { instances: string[]; kind?: string; on: SearchBackend }[] = [];
  const chunk = (list: string[], on: SearchBackend, kind?: string) => {
    for (let i = 0; i < list.length; i += MAX_INSTANCES_PER_REQUEST) {
      batches.push({
        instances: list.slice(i, i + MAX_INSTANCES_PER_REQUEST),
        on,
        ...(kind ? { kind } : {}),
      });
    }
  };
  for (const [group, on] of [
    [filled, backend],
    [filling, localInstance()],
  ] as const) {
    chunk(
      group.filter((e) => e.row.kind === "records").map((e) => e.row.instance),
      on,
      nativeKind,
    );
    chunk(
      group.filter((e) => e.row.kind !== "records").map((e) => e.row.instance),
      on,
    );
  }
  const limit = Math.min(MAX_WINDOW, MAX_RESULTS_PER_REQUEST);
  const [lists, names] = await Promise.all([
    Promise.all(
      batches.map(async (b) => {
        const start = Date.now();
        const hits = await b.on.search({
          instances: b.instances,
          query,
          limit,
          ...(b.kind ? { kind: b.kind } : {}),
        });
        // These calls overlap. Record the critical path, never the sum or any search content.
        if (b.on.mode === "cloudflare") timing.aiMs = Math.max(timing.aiMs, Date.now() - start);
        return hits;
      }),
    ),
    backend.connected
      ? nameMatches(
          ctx,
          filled.filter((e) => e.row.kind === "drive").map((e) => e.row),
          query,
        )
      : [],
  ]);
  const best = new Map<string, Candidate>();
  const literal = literalLookup(query);
  const hits = lists.flat();
  const sections = await verifiedSections(ctx.workspaceId, hits);
  for (const hit of hits) {
    const index = byInstance.get(hit.instance);
    if (!index) continue; // an instance this search did not ask for is never used
    const node = sectionNode(hit.key);
    const section = sections.get(hit.key);
    if (
      node &&
      (!backend.connected ||
        !served(index, backend) ||
        index.kind !== "drive" ||
        section?.driveId !== index.sourceId)
    ) {
      continue;
    }
    // Filter before deduplication so a higher-ranked, unrelated passage from
    // the same file cannot displace the matching one. Names are searched below.
    if (literal && index.kind === "drive") {
      const passage = hit.text.replaceAll(/<!--\s*page \d+\s*-->|\[\[page \d+\]\]/gi, " ");
      if (!passage.toLowerCase().includes(literal)) continue;
    }
    const ref = node ? itemRef("file", node) : refOf(index, hit);
    if (!ref) continue;
    const key = refString(ref);
    const at = Number(hit.metadata.updated) || hit.at;
    const have = best.get(key);
    if (!have || hit.score > have.score || (section && !have.pages && hit.score === have.score)) {
      best.set(key, {
        ref,
        pages: section?.range,
        text: hit.text,
        score: hit.score,
        at,
        index,
        revision: hit.metadata.revision,
        key: hit.key.replace(/\.md$/, ""),
      });
    }
  }
  for (const file of names) {
    if (literal && !file.name.toLowerCase().includes(literal)) continue;
    const ref = itemRef("file", file.id);
    const key = refString(ref);
    const have = best.get(key);
    // A name that holds every word ranks first; a chunk of the file's content, when there is one, stays the excerpt.
    best.set(
      key,
      have
        ? { ...have, score: 1 }
        : { ref, text: file.name, score: 1, at: file.at, index: file.index, key: file.id },
    );
  }
  return [...best.entries()]
    .sort((a, b) => b[1].score - a[1].score || a[0].localeCompare(b[0]))
    .slice(0, MAX_WINDOW)
    .map(([, c]) => c);
}

// --- Cursor ------------------------------------------------------------------------------------------------------------------

async function fingerprint(ctx: ItemContext, scope: Scope, query: string): Promise<string> {
  const text = [
    ctx.workspaceId,
    ctx.me.type,
    ctx.me.id,
    ctx.agentId ?? "",
    scope.value,
    query.toLowerCase(),
  ].join("\u0000");
  const bytes = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)),
  );
  return Array.from(bytes.slice(0, 8), (b) => b.toString(16).padStart(2, "0")).join("");
}

const b64 = (text: string) =>
  btoa(text).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
const unb64 = (text: string) => atob(text.replaceAll("-", "+").replaceAll("_", "/"));

async function offsetOf(cursor: string | undefined, expected: string): Promise<number> {
  if (!cursor) return 0;
  try {
    const { o, f } = JSON.parse(unb64(cursor)) as { o: number; f: string };
    if (f === expected && Number.isInteger(o) && o >= 0 && o < MAX_WINDOW) return o;
  } catch {
    // falls through
  }
  throw new ApiProblem(
    400,
    "invalid_cursor",
    "The cursor is not valid for this search. Start from the first page",
  );
}

// --- Search ------------------------------------------------------------------------------------------------------------------

const GROUP = 8;

/** Read connected records again. Table hits get their current text and timestamp together
 * from the authorized row resolver, so no customer store is queried on the strength of a hit. */
async function currentTexts(
  group: Candidate[],
  backend: SearchBackend,
): Promise<Map<Candidate, LiveText | undefined>> {
  const out = new Map<Candidate, LiveText | undefined>();
  const byIndex = new Map<string, Candidate[]>();
  for (const c of group) {
    if (backend.connected && c.index.kind === "records" && served(c.index, backend)) {
      byIndex.set(c.index.id, [...(byIndex.get(c.index.id) ?? []), c]);
    }
  }
  await Promise.all(
    [...byIndex.values()].map(async (list) => {
      const spec = JSON.parse(list[0]!.index.spec) as Extract<IndexSpec, { kind: "records" }>;
      const texts = await currentText(
        spec,
        list.map((c) => c.key),
      );
      for (const c of list) out.set(c, texts.get(c.key));
    }),
  );
  return out;
}

async function open(
  resolve: ReturnType<typeof resolveGroup>,
  scope: Scope,
  query: string,
  c: Candidate,
  now: Map<Candidate, LiveText | undefined>,
): Promise<SearchResult | null> {
  let found;
  try {
    found = await resolve(c.ref);
  } catch (error) {
    if (isMissing(error)) return null; // revoked, deleted or never allowed: dropped without a trace
    throw error;
  }
  const { item, text } = found;
  if (scope.kinds && !scope.kinds.has(item.kind)) return null;
  if (
    scope.inside &&
    item.ref !== scope.inside &&
    !item.breadcrumbs.some((b) => b.ref === scope.inside)
  ) {
    return null;
  }
  if (item.kind === "row") {
    if (!text?.trim() || (c.at !== null && c.at !== found.rowUpdatedAt)) return null; // archived, changed or no searchable fields
    // The index may still hold a field that no longer counts (archived, or not a text field): a match that rests only on words
    // of the old index text and not on the row's current text fields is not a match.
    if (overlaps(query, plain(c.text)) && !overlaps(query, text)) return null;
  }
  // A row's excerpt is rebuilt from its current text fields; any other item shows the chunk the index matched, or, for a record of
  // a connected index, its current text. The chunk starts with the item's title (the index reads "title, then content"); the title
  // is shown on its own, so it is not repeated.
  let chunk =
    c.index.kind === "drive"
      ? c.text
          .replaceAll(/<!--\s*page \d+\s*-->/gi, " ")
          .replaceAll(/^#{1,6}\s+/gm, "")
          .trim()
      : plain(c.text);
  if (now.has(c)) {
    const live = now.get(c);
    // A semantic match may share no words with the question. Reject an old version even then.
    if (!live || (c.at !== null && c.at !== live.updated)) return null;
    if (
      c.index.signature === RECORDS &&
      c.revision !== (await recordRevision(c.index.instance, c.key, live))
    ) {
      return null;
    }
    const current = live.text;
    if (item.kind !== "row" && overlaps(query, chunk) && !overlaps(query, plain(current))) {
      return null;
    }
    chunk = plain(current.includes("\n") ? current.slice(current.indexOf("\n") + 1) : "");
  }
  // Check the authorized, current text, never generated index IDs or metadata.
  const literal = literalLookup(query);
  if (literal && c.index.kind !== "drive") {
    const content = item.kind === "row" ? text : chunk;
    if (!item.title.toLowerCase().includes(literal) && !content?.toLowerCase().includes(literal)) {
      return null;
    }
  }
  const body = chunk.toLowerCase().startsWith(item.title.toLowerCase())
    ? chunk.slice(item.title.length).trim()
    : chunk;
  const snippet = item.kind === "row" ? excerpt(text ?? "", query) : excerpt(body, query);
  return {
    ref: item.ref,
    kind: item.kind,
    typeLabel: item.typeLabel,
    title: item.title,
    snippet: c.pages ? pagePassage(c.pages, c.text, query) : snippet,
    path: item.breadcrumbs.slice(0, -1).map((b) => ({ label: b.label, ref: b.ref, path: b.path })),
    date: c.at ? new Date(c.at).toISOString() : null,
    url: item.url,
    link: item.path,
  };
}

export async function runSearch(ctx: ItemContext, request: SearchRequest): Promise<SearchPage> {
  const started = Date.now();
  const split = splitQuery(request.query);
  const query = split.query.slice(0, QUERY_MAX);
  if (!query) throw new ApiProblem(400, "invalid_request", "Type something to search for");
  if (request.query.length > QUERY_MAX * 2) {
    throw new ApiProblem(400, "invalid_request", `A search can be up to ${QUERY_MAX} characters`);
  }
  const limit = Math.min(Math.max(Math.floor(request.limit ?? DEFAULT_LIMIT), 1), MAX_LIMIT);

  const scope = await resolveScope(
    ctx,
    request.scope?.trim() ? request.scope : (split.typed ?? "all"),
  );
  const print = await fingerprint(ctx, scope, query);
  const offset = await offsetOf(request.cursor, print);

  const found = await eligible(ctx, scope);
  const prepared = Date.now();
  const timing = { aiMs: 0 };
  const candidates = found.length > 0 ? await retrieve(ctx, scope, query, found, timing) : [];
  const retrieved = Date.now();

  const backend = await searchBackend(ctx.workspaceId);
  const valid: { at: number; result: SearchResult }[] = [];
  let position = offset;
  while (position < candidates.length && valid.length <= limit) {
    const group = candidates.slice(position, position + GROUP);
    const now = await currentTexts(group, backend);
    const resolve = resolveGroup(
      ctx,
      group.map((c) => c.ref),
    );
    const opened = await Promise.all(group.map((c) => open(resolve, scope, query, c, now)));
    opened.forEach((result, i) => {
      if (result) valid.push({ at: position + i, result });
    });
    position += group.length;
  }
  const results = valid.slice(0, limit).map((v) => v.result);
  const next = valid.length > limit ? b64(JSON.stringify({ o: valid[limit]!.at, f: print })) : null;

  const verified = Date.now();
  if (!readOnly() && !request.cursor) {
    await record(ctx, scope, request.via).catch((error) =>
      console.error("Search activity was not recorded", error),
    );
  }
  if (request.via === "console") {
    console.info({
      event: "search_timing",
      prepareMs: prepared - started,
      retrieveMs: retrieved - prepared,
      aiMs: timing.aiMs,
      verifyMs: verified - retrieved,
      auditMs: Date.now() - verified,
    });
  }
  return { query, scope: { value: scope.value, label: scope.label }, results, next };
}

/** One row per search that ran: who, where and through which interface. No query, no result, no count. */
async function record(ctx: ItemContext, scope: Scope, via: SearchRequest["via"]) {
  const agentId = ctx.agentId ?? "";
  if (agentId) {
    const [known] = await db
      .select({ id: agents.id })
      .from(agents)
      .where(and(eq(agents.workspaceId, ctx.workspaceId), eq(agents.id, agentId)))
      .limit(1);
    if (!known) return;
  }
  await db.insert(searchEvents).values({
    id: newId("se"),
    workspaceId: ctx.workspaceId,
    actorType: ctx.me.type,
    actorId: ctx.me.id,
    agentId,
    scope: scope.label.slice(0, 80),
    via,
    createdAt: new Date(),
  });
}
