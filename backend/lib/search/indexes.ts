/**
 * The registry of search indexes (`search_indexes`) and how they come to exist. An index is created
 *  - for a drive, when its first file is stored (an agent's private drive and a shared drive alike) and then reused,
 *  - for the workspace's records (tasks, calendar, mail, agents, databases), on the first search,
 *  - for each table of a database the asker may open, on the first search that reaches it and again when its text columns change.
 * Provisioning never decides access: a search reads only the indexes the asker's current access reaches (engine.ts).
 */
import { driveBuckets, driveNodes, searchIndexes } from "@schema";
import { and, eq, inArray, isNull, or } from "void/db";

import { readOnly } from "@/server/cutover";
import { db } from "@/server/database";

import type { Opened } from "../databases/access";
import { loadCatalog } from "../databases/catalog";
import type { TableDef } from "../databases/catalog";
import { ready } from "../databases/databases";
import { ident } from "../databases/sqlgen";
import { newId } from "../ids";
import { localInstance, searchBackend } from "./backend";
import { SEARCHABLE_FIELD_TYPES } from "./types";
import type { IndexSpec } from "./types";

export type IndexRow = typeof searchIndexes.$inferSelect;

const SAFE = /^[A-Za-z0-9_]+$/;
/** A table's index is re-checked at most this often (a changed table is noticed on the first search after it). */
export const RECONCILE_MS = 10 * 60_000;

const instanceId = () => `ix-${crypto.randomUUID().replaceAll("-", "").slice(0, 24)}`;
const quote = (text: string) => `'${text.replaceAll("'", "''")}'`;

export const recordsQuery = (workspaceId: string): string => {
  if (!SAFE.test(workspaceId)) throw new Error("Unsafe workspace id");
  return `SELECT id, title, content, kind AS meta_kind, updated_at AS meta_updated FROM (SELECT * FROM search_records UNION ALL SELECT * FROM search_database_records) WHERE workspace_id = ${quote(workspaceId)}`;
};

/** The columns of a table that are matched AND may be shown: its active text fields. One rule for both (types.ts). */
export const searchableFields = <F extends { type: string; archived: boolean }>(table: {
  fields: F[];
}): F[] =>
  table.fields.filter(
    (f) => !f.archived && (SEARCHABLE_FIELD_TYPES as readonly string[]).includes(f.type),
  );

export function tableQuery(table: TableDef): { query: string; columns: string[] } | null {
  const fields = searchableFields(table);
  if (fields.length === 0) return null;
  const columns = fields.map((f) => f.key);
  const text = (c: string) => `COALESCE(${ident(c)}, '')`;
  const content = columns.map(text).join(` || ' ' || `);
  const query = `SELECT "id" AS id, COALESCE(NULLIF(trim(${text(columns[0]!)}), ''), "id") AS title, trim(${content}) AS content, 'row' AS meta_kind, "updated_at" AS meta_updated FROM ${ident(table.key)} WHERE "archived_at" IS NULL`;
  return { query, columns };
}

const find = async (workspaceId: string, kind: IndexRow["kind"], sourceId: string) =>
  (
    await db
      .select()
      .from(searchIndexes)
      .where(
        and(
          eq(searchIndexes.workspaceId, workspaceId),
          eq(searchIndexes.kind, kind),
          eq(searchIndexes.sourceId, sourceId),
        ),
      )
      .limit(1)
  )[0];

/** The mark of an index that Cloudflare fills from its connected source: `src-<what it reads>`. */
export const CONNECTED = "src-";
export const RECORDS = "push-records-v2";

export async function digest(text: string): Promise<string> {
  const bytes = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)),
  );
  return Array.from(bytes.slice(0, 12), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Some kinds lack a modification timestamp. Validate the actual text even for semantic matches. */
export const recordRevision = (
  instance: string,
  key: string,
  doc: { updated: number; text: string },
) => digest(JSON.stringify([instance, key, doc.updated, doc.text]));

/** The registry row for a source (created on first use) with its instance brought in line with `spec`. Safe to repeat and to race. */
async function provision(
  workspaceId: string,
  kind: IndexRow["kind"],
  sourceId: string,
  signature: string,
  build: (instance: string) => IndexSpec,
): Promise<IndexRow> {
  let row = await find(workspaceId, kind, sourceId);
  if (readOnly()) {
    // Rebuild an in-memory reader if the process restarted. Do not mutate the registry.
    const now = new Date();
    const held = row ?? {
      id: newId("si"),
      workspaceId,
      kind,
      sourceId,
      instance: instanceId(),
      signature: "",
      spec: "",
      status: "pending" as const,
      lastError: "",
      createdAt: now,
      updatedAt: now,
      syncedAt: null,
      fillAfter: "",
      filledAt: null,
      sweepAfter: "",
      sweptAt: null,
      verifyPage: 0,
    };
    await fallback(build(held.instance));
    return held;
  }
  const backend = await searchBackend(workspaceId);
  if (kind === "records" && backend.records) {
    if (row?.signature !== RECORDS) {
      const now = new Date();
      const instance = instanceId();
      const spec = JSON.stringify({
        ...build(instance),
        ...(row?.signature.startsWith(CONNECTED) ? { previous: row.instance } : {}),
      });
      const next = {
        signature: RECORDS,
        status: "pending" as const,
        instance,
        spec,
        updatedAt: now,
        sweptAt: null,
        syncedAt: null,
        lastError: "",
        filledAt: null,
        fillAfter: "",
        verifyPage: 0,
        sweepAfter: "",
      };
      if (row) {
        await db
          .update(searchIndexes)
          .set(next)
          .where(and(eq(searchIndexes.id, row.id), eq(searchIndexes.instance, row.instance)));
      } else {
        await db
          .insert(searchIndexes)
          .values({ id: newId("si"), workspaceId, kind, sourceId, createdAt: now, ...next })
          .onConflictDoNothing();
      }
      row = await find(workspaceId, kind, sourceId);
      if (row?.signature !== RECORDS) throw new Error("Records registry changed");
    }
    if (row.status !== "ready") await fallback(build(row.instance));
    return row;
  }
  if (backend.connected) {
    return provisionConnected(workspaceId, kind, sourceId, signature, build, row);
  }
  // A workspace that left connected search keeps its mark until the job has stopped the instance's sync (sync.ts); meanwhile the built-in matcher answers.
  if (row?.signature.startsWith(CONNECTED) || row?.signature === RECORDS) {
    await fallback(build(row.instance));
    return row;
  }
  if (
    row &&
    row.status === "ready" &&
    row.signature === signature &&
    (!backend.has || backend.has(row.instance))
  ) {
    return row;
  }
  const now = new Date();
  if (!row) {
    try {
      await db.insert(searchIndexes).values({
        id: newId("si"),
        workspaceId,
        kind,
        sourceId,
        instance: instanceId(),
        signature: "",
        status: "pending",
        createdAt: now,
        updatedAt: now,
      });
    } catch {
      // another request created it first
    }
    row = (await find(workspaceId, kind, sourceId))!;
  }
  try {
    await backend.ensure(build(row.instance));
    if (row.signature === "") {
      await backend
        .sync(row.instance)
        .catch((error) => console.error("Search sync was not started", error));
    }
    await db
      .update(searchIndexes)
      .set({ signature, status: "ready", lastError: "", updatedAt: now, syncedAt: now })
      .where(eq(searchIndexes.id, row.id));
  } catch (error) {
    await db
      .update(searchIndexes)
      .set({
        status: "failed",
        lastError: (error instanceof Error ? error.message : "unknown").slice(0, 300),
        updatedAt: now,
      })
      .where(eq(searchIndexes.id, row.id));
    throw error;
  }
  return (await find(workspaceId, kind, sourceId))!;
}

/**
 * A connected source : a request only writes the registry row (status `pending`) with
 * what the instance must read. It never calls Cloudflare, so an upload or a search neither waits for nor fails with the creation of an
 * instance; the job (sync.ts) creates it and marks it `ready` once Cloudflare's first sync job has completed. An index made any other
 * way gets a NEW instance, so an instance someone once uploaded documents to is never used. A changed table keeps its instance.
 */
async function provisionConnected(
  workspaceId: string,
  kind: IndexRow["kind"],
  sourceId: string,
  signature: string,
  build: (instance: string) => IndexSpec,
  found: IndexRow | undefined,
): Promise<IndexRow> {
  const mark = `${CONNECTED}${signature}`;
  const mine = found?.signature.startsWith(CONNECTED) ? found : undefined;
  const instance = mine?.instance ?? instanceId();
  const spec = JSON.stringify(build(instance));
  if (mine && mine.signature === mark && mine.spec === spec) {
    if (mine.status !== "ready") await fallback(build(instance));
    return mine;
  }
  const now = new Date();
  const next = {
    signature: mark,
    spec,
    instance,
    status: "pending" as const,
    lastError: "",
    syncedAt: null,
    sweptAt: null,
    updatedAt: now,
  };
  if (found) await db.update(searchIndexes).set(next).where(eq(searchIndexes.id, found.id));
  else {
    try {
      await db
        .insert(searchIndexes)
        .values({ id: newId("si"), workspaceId, kind, sourceId, createdAt: now, ...next });
    } catch {
      // another request created it first
    }
  }
  const made = (await find(workspaceId, kind, sourceId))!;
  if (made.status !== "ready") await fallback(build(made.instance));
  return made;
}

/** Until Cloudflare's first sync of an index has completed, the built-in matcher answers for its source; it learns the source here (cheap when nothing changed). */
const fallback = (spec: IndexSpec) =>
  localInstance()
    .ensure(spec)
    .catch((error) =>
      console.error("Search could not prepare the built-in matcher for a syncing index", error),
    );

/** The drives that hold a file and have no index. */
export async function unindexedDrives(workspaceId: string): Promise<string[]> {
  const rows = await db
    .selectDistinct({ id: driveNodes.driveId })
    .from(driveNodes)
    .leftJoin(
      searchIndexes,
      and(
        eq(searchIndexes.workspaceId, driveNodes.workspaceId),
        eq(searchIndexes.kind, "drive"),
        eq(searchIndexes.sourceId, driveNodes.driveId),
      ),
    )
    .where(
      and(
        eq(driveNodes.workspaceId, workspaceId),
        eq(driveNodes.kind, "file"),
        isNull(searchIndexes.id),
      ),
    );
  return rows.map((r) => r.id);
}

/** Called after a file is stored: the drive's index exists from its first file on (an agent's private drive and a shared one alike). */
export async function ensureDriveIndex(workspaceId: string, driveId: string): Promise<void> {
  const [bucket] = await db
    .select()
    .from(driveBuckets)
    .where(and(eq(driveBuckets.workspaceId, workspaceId), eq(driveBuckets.driveId, driveId)))
    .limit(1);
  if (!bucket || bucket.status !== "ready") return;
  await provision(workspaceId, "drive", driveId, bucket.physicalName, (instance) => ({
    kind: "drive",
    instance,
    workspaceId,
    bucket: bucket.physicalName,
  }));
}

export const ensureRecordsIndex = (workspaceId: string) =>
  provision(workspaceId, "records", "", "records-v1", (instance) => ({
    kind: "records",
    instance,
    workspaceId,
    query: recordsQuery(workspaceId),
  }));

/**
 * Brings the indexes of a database's tables in line with its catalog (one per table with text fields). Throttled: it reads the
 * catalog only when no table has an index yet or the newest one is older than RECONCILE_MS.
 */
export async function ensureTableIndexes(opened: Opened, force = false): Promise<void> {
  const { database } = opened;
  const have = (
    await db
      .select()
      .from(searchIndexes)
      .where(
        and(eq(searchIndexes.workspaceId, database.workspaceId), eq(searchIndexes.kind, "table")),
      )
  ).filter((r) => r.sourceId.startsWith(`${database.id}/`));
  const newest = Math.max(0, ...have.map((r) => r.updatedAt.getTime()));
  const backend = await searchBackend(database.workspaceId);
  const forgotten =
    (Boolean(backend.has) && have.some((r) => !backend.has!(r.instance))) ||
    have.some(
      (r) =>
        (r.status === "building" || r.status === "pending") && !localInstance().has!(r.instance),
    ) ||
    (backend.connected !== undefined && have.some((r) => !r.signature.startsWith(CONNECTED)));
  if (!force && !forgotten && have.length > 0 && Date.now() - newest < RECONCILE_MS) return;
  const checked = new Date();
  const r = await ready(opened);
  const catalog = await loadCatalog(r);
  const unchanged = [];
  for (const table of catalog.tables.filter((t) => !t.archived)) {
    const built = tableQuery(table);
    if (!built) continue;
    const source = `${database.id}/${table.key}`;
    const row = await provision(
      database.workspaceId,
      "table",
      source,
      await digest(built.query),
      (instance) => ({
        kind: "table",
        instance,
        workspaceId: database.workspaceId,
        d1: r.uuid,
        query: built.query,
        table: table.key,
        columns: built.columns,
      }),
    );
    const before = have.find((index) => index.id === row.id);
    if (before && row.status === "ready" && before.signature === row.signature) {
      unchanged.push(
        and(
          eq(searchIndexes.id, row.id),
          eq(searchIndexes.signature, before.signature),
          eq(searchIndexes.updatedAt, before.updatedAt),
        ),
      );
    }
  }
  // Renew the interval even if the definition stayed identical. A concurrent layout change
  // invalidates updatedAt and must win over a check that started before it.
  if (!readOnly() && unchanged.length > 0) {
    await db
      .update(searchIndexes)
      .set({ updatedAt: checked })
      .where(and(eq(searchIndexes.workspaceId, database.workspaceId), or(...unchanged)));
  }
}

/**
 * The indexes a search may use. One that Cloudflare has not finished its first sync of is included: its source is answered by the
 * built-in matcher until then, so turning search on never shows an empty result.
 */
export const registryFor = (workspaceId: string) =>
  db
    .select()
    .from(searchIndexes)
    .where(
      and(
        eq(searchIndexes.workspaceId, workspaceId),
        inArray(searchIndexes.status, ["ready", "building", "pending"]),
      ),
    );
