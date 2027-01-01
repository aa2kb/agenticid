import { agents, driveNodes } from "@schema";
import { and, asc, eq, inArray, sql } from "void/db";

import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import { auditEntry } from "../agents/audit-entry";
import { ApiProblem, notFound } from "../api/problem";
import { newId } from "../ids";
/** Folders and files of a drive: listing, search, folders, upload and download. Names live in D1, bytes in the drive's bucket. */
import { ensureDriveIndex } from "../search/indexes";
import { can, openDrive, provision } from "./drives";
import type { Who } from "./drives";
import { cleanName, contentTypeFor, MAX_DEPTH, MAX_FILE_BYTES, OPAQUE } from "./names";
import { bucketStore, parseRange, StorageError } from "./store";
import type { StoredObject } from "./store";

export type NodeRow = typeof driveNodes.$inferSelect;

export type NodeInfo = {
  id: string;
  kind: "folder" | "file";
  name: string;
  parentId: string | null;
  contentType: string | null;
  size: number | null;
  createdBy: string;
  createdAt: number;
  updatedAt: number;
};

export const PAGE_DEFAULT = 200;
export const PAGE_MAX = 500;

const toInfo = (n: NodeRow, creators: Map<string, string>): NodeInfo => ({
  id: n.id,
  kind: n.kind,
  name: n.name,
  parentId: n.parentId || null,
  contentType: n.kind === "file" ? n.contentType : null,
  size: n.kind === "file" ? n.sizeBytes : null,
  createdBy: creators.get(n.createdByAgentId) ?? "",
  createdAt: n.createdAt.getTime(),
  updatedAt: n.updatedAt.getTime(),
});

async function withCreators(workspaceId: string, rows: NodeRow[]): Promise<NodeInfo[]> {
  const ids = [...new Set(rows.map((r) => r.createdByAgentId))];
  const named =
    ids.length > 0
      ? await db
          .select({ id: agents.id, name: agents.displayName })
          .from(agents)
          .where(and(eq(agents.workspaceId, workspaceId), inArray(agents.id, ids)))
      : [];
  const creators = new Map(named.map((a) => [a.id, a.name]));
  return rows.map((r) => toInfo(r, creators));
}

async function folderOf(who: Who, driveId: string, folderId: string): Promise<NodeRow | null> {
  if (!folderId) return null;
  const [row] = await db
    .select()
    .from(driveNodes)
    .where(
      and(
        eq(driveNodes.workspaceId, who.workspaceId),
        eq(driveNodes.driveId, driveId),
        eq(driveNodes.id, folderId),
        eq(driveNodes.kind, "folder"),
      ),
    )
    .limit(1);
  if (!row) throw notFound();
  return row;
}

/** The folders from the root down to this one (the breadcrumbs). */
async function trail(who: Who, driveId: string, folder: NodeRow | null): Promise<NodeInfo[]> {
  const chain: NodeRow[] = [];
  let current = folder;
  while (current && chain.length <= MAX_DEPTH + 1) {
    chain.unshift(current);
    current = current.parentId ? await folderOf(who, driveId, current.parentId) : null;
  }
  return withCreators(who.workspaceId, chain);
}

const likeEscape = (text: string) => text.replaceAll(/[\\%_]/g, (c) => `\\${c}`);

export type Listing = {
  folder: NodeInfo | null;
  path: NodeInfo[];
  items: NodeInfo[];
  next: string | null;
};

/**
 * The items of one folder (the root when `parentId` is empty): folders first, then by name. `q` keeps the names that
 * contain it, in this folder only. A Viewer, Editor or Owner may list; anyone else gets 404.
 */
export async function listNodes(
  who: Who,
  driveId: string,
  opts: {
    parentId?: string | undefined;
    q?: string | undefined;
    cursor?: string | undefined;
    limit?: number | undefined;
  },
): Promise<Listing> {
  const { role } = await openDrive(who, driveId);
  if (!can.read(role)) throw notFound();
  const folder = await folderOf(who, driveId, opts.parentId ?? "");
  const limit = Math.min(
    Math.max(Math.trunc(opts.limit ?? PAGE_DEFAULT) || PAGE_DEFAULT, 1),
    PAGE_MAX,
  );
  const offset = Math.max(Number.parseInt(opts.cursor ?? "0", 10) || 0, 0);
  const q = opts.q?.normalize("NFC").trim().toLowerCase().slice(0, 100);
  const rows = await db
    .select()
    .from(driveNodes)
    .where(
      and(
        eq(driveNodes.workspaceId, who.workspaceId),
        eq(driveNodes.driveId, driveId),
        eq(driveNodes.parentId, opts.parentId ?? ""),
        q ? sql`${driveNodes.nameKey} LIKE ${`%${likeEscape(q)}%`} ESCAPE '\\'` : undefined,
      ),
    )
    .orderBy(
      sql`CASE ${driveNodes.kind} WHEN 'folder' THEN 0 ELSE 1 END`,
      asc(driveNodes.nameKey),
      asc(driveNodes.id),
    )
    .limit(limit + 1)
    .offset(offset);
  const page = rows.slice(0, limit);
  const [items, path] = await Promise.all([
    withCreators(who.workspaceId, page),
    trail(who, driveId, folder),
  ]);
  return {
    folder: path.at(-1) ?? null,
    path,
    items,
    next: rows.length > limit ? String(offset + limit) : null,
  };
}

function nameOrThrow(raw: string) {
  const name = cleanName(raw);
  if (!name.ok) throw new ApiProblem(400, "invalid_input", name.message);
  return name;
}

async function taken(
  who: Who,
  driveId: string,
  parentId: string,
  nameKey: string,
): Promise<boolean> {
  const [row] = await db
    .select({ id: driveNodes.id })
    .from(driveNodes)
    .where(
      and(
        eq(driveNodes.driveId, driveId),
        eq(driveNodes.parentId, parentId),
        eq(driveNodes.nameKey, nameKey),
        eq(driveNodes.workspaceId, who.workspaceId),
      ),
    )
    .limit(1);
  return Boolean(row);
}

const isNameConflict = (error: unknown) =>
  /UNIQUE constraint failed/i.test(String((error as Error)?.message ?? "")) ||
  /UNIQUE constraint failed/i.test(String((error as { cause?: Error })?.cause?.message ?? ""));

async function writableDrive(who: Who, driveId: string, parentId: string) {
  const opened = await openDrive(who, driveId);
  if (!can.write(opened.role)) {
    // A Viewer sees the drive, so the refusal can say why; everyone else got 404 above.
    throw new ApiProblem(403, "forbidden", "Your role on this drive does not allow that");
  }
  const parent = await folderOf(who, driveId, parentId);
  if (parent) {
    const depth = (await trail(who, driveId, parent)).length;
    if (depth >= MAX_DEPTH) {
      throw new ApiProblem(409, "too_deep", `Folders can be nested ${MAX_DEPTH} levels deep`);
    }
  }
  return opened;
}

export async function createFolder(
  who: Who,
  driveId: string,
  input: { parentId?: string | undefined; name: string },
): Promise<NodeInfo> {
  const parentId = input.parentId ?? "";
  const { drive } = await writableDrive(who, driveId, parentId);
  const name = nameOrThrow(input.name);
  if (await taken(who, driveId, parentId, name.key)) {
    throw new ApiProblem(409, "name_taken", "Something in this folder already has that name");
  }
  const now = new Date();
  const row = {
    id: newId("nd"),
    workspaceId: who.workspaceId,
    driveId,
    parentId,
    kind: "folder" as const,
    name: name.name,
    nameKey: name.key,
    contentType: "",
    sizeBytes: 0,
    objectKey: "",
    createdByAgentId: who.agentId,
    createdAt: now,
    updatedAt: now,
  };
  try {
    await atomic([
      db.insert(driveNodes).values(row),
      auditEntry(
        { workspaceId: who.workspaceId, actorType: "agent", actorId: who.agentId },
        "drive.folder_created",
        "drive",
        drive.id,
        now,
      ),
    ]);
  } catch (error) {
    if (isNameConflict(error)) {
      throw new ApiProblem(409, "name_taken", "Something in this folder already has that name");
    }
    throw error;
  }
  return (await withCreators(who.workspaceId, [row]))[0]!;
}

/** Stores a file: the bytes first, then the row; if the row cannot be written the bytes are removed again. */
export async function uploadFile(
  who: Who,
  driveId: string,
  input: { parentId?: string | undefined; name: string; bytes: ArrayBuffer },
): Promise<NodeInfo> {
  const parentId = input.parentId ?? "";
  if (input.bytes.byteLength > MAX_FILE_BYTES) {
    throw new ApiProblem(
      413,
      "file_too_large",
      `Files can be up to ${MAX_FILE_BYTES / 1024 / 1024} MiB`,
    );
  }
  const { drive, bucket } = await writableDrive(who, driveId, parentId);
  const name = nameOrThrow(input.name);
  if (await taken(who, driveId, parentId, name.key)) {
    throw new ApiProblem(409, "name_taken", "Something in this folder already has that name");
  }
  await provision(bucket);
  const store = bucketStore();
  if (!store) {
    throw new ApiProblem(
      503,
      "storage_unavailable",
      "Drive storage is not configured on this server",
    );
  }
  const id = newId("nd");
  const objectKey = `nodes/${id}`;
  const contentType = contentTypeFor(name.name);
  try {
    await store.put(bucket.physicalName, objectKey, input.bytes, contentType);
  } catch (error) {
    console.error("Drive upload failed", error);
    throw new ApiProblem(503, "drive_not_ready", "The file could not be stored. Try again");
  }
  const now = new Date();
  const row = {
    id,
    workspaceId: who.workspaceId,
    driveId,
    parentId,
    kind: "file" as const,
    name: name.name,
    nameKey: name.key,
    contentType,
    sizeBytes: input.bytes.byteLength,
    objectKey,
    createdByAgentId: who.agentId,
    createdAt: now,
    updatedAt: now,
  };
  try {
    await atomic([
      db.insert(driveNodes).values(row),
      auditEntry(
        { workspaceId: who.workspaceId, actorType: "agent", actorId: who.agentId },
        "drive.file_uploaded",
        "drive",
        drive.id,
        now,
      ),
    ]);
  } catch (error) {
    await store
      .remove(bucket.physicalName, objectKey)
      .catch((error_) => console.error("Could not remove an unreferenced drive object", error_));
    if (isNameConflict(error)) {
      throw new ApiProblem(409, "name_taken", "Something in this folder already has that name");
    }
    throw error;
  }
  // The drive's search index is made when its first file arrives and reused afterwards. Search must never break an upload.
  await ensureDriveIndex(who.workspaceId, driveId).catch((error) =>
    console.error("Search index for a drive was not prepared", error),
  );
  return (await withCreators(who.workspaceId, [row]))[0]!;
}

export async function fileInfo(who: Who, driveId: string, nodeId: string): Promise<NodeInfo> {
  return (await nodeWithDrive(who, driveId, nodeId)).n;
}

/** Use the drive that authorized the node for its breadcrumb and comment permission. */
export async function nodeWithDrive(who: Who, driveId: string, nodeId: string) {
  const { role, drive } = await openDrive(who, driveId);
  if (!can.read(role)) throw notFound();
  const [row] = await db
    .select()
    .from(driveNodes)
    .where(
      and(
        eq(driveNodes.workspaceId, who.workspaceId),
        eq(driveNodes.driveId, driveId),
        eq(driveNodes.id, nodeId),
      ),
    )
    .limit(1);
  if (!row) throw notFound();
  return {
    n: (await withCreators(who.workspaceId, [row]))[0]!,
    d: { id: drive.id, name: drive.name, role },
  };
}

export type Delivery = {
  node: NodeRow;
  object: StoredObject;
  contentType: string;
  inline: boolean;
};

/** Types shown in the browser without a download. Everything else is an attachment. */
const INLINE = (type: string) =>
  type === "image/png" ||
  type === "image/jpeg" ||
  type.startsWith("audio/") ||
  type === "text/plain" ||
  type === "text/csv" ||
  type === "text/markdown";

/** The file's bytes (or the requested range of them) for an agent that may read the drive. */
export async function readFile(
  who: Who,
  driveId: string,
  nodeId: string,
  opts: { range?: string | null | undefined; download?: boolean | undefined },
): Promise<Delivery | { unsatisfiable: number }> {
  const { bucket, role } = await openDrive(who, driveId);
  if (!can.read(role)) throw notFound();
  const [node] = await db
    .select()
    .from(driveNodes)
    .where(
      and(
        eq(driveNodes.workspaceId, who.workspaceId),
        eq(driveNodes.driveId, driveId),
        eq(driveNodes.id, nodeId),
        eq(driveNodes.kind, "file"),
      ),
    )
    .limit(1);
  if (!node) throw notFound();
  if (bucket.status !== "ready") {
    throw new ApiProblem(503, "drive_not_ready", "The drive's storage is not ready yet. Try again");
  }
  const store = bucketStore();
  if (!store) {
    throw new ApiProblem(
      503,
      "storage_unavailable",
      "Drive storage is not configured on this server",
    );
  }
  const range = parseRange(opts.range, node.sizeBytes);
  if (range === "invalid") return { unsatisfiable: node.sizeBytes };
  let object: StoredObject | null;
  try {
    object = await store.get(bucket.physicalName, node.objectKey, range);
  } catch (error) {
    if (error instanceof StorageError) console.error("Drive read failed", error);
    else console.error(error);
    throw new ApiProblem(503, "drive_not_ready", "The file could not be read. Try again");
  }
  if (!object) throw notFound();
  const contentType = node.contentType || OPAQUE;
  return { node, object, contentType, inline: !opts.download && INLINE(contentType) };
}
