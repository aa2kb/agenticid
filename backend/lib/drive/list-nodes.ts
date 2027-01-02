import { driveNodes } from "@schema";
import { and, asc, eq, sql } from "void/db";

import { db } from "@/server/database";

import { notFound } from "../api/not-found";
import { can } from "./access";
import type { DriveRow, Who } from "./access";
import { folderTrail } from "./folder-trail";
import { loadCreators } from "./load-creators";
import { toInfo } from "./node-info";
import type { NodeInfo, NodeRow } from "./node-info";
import { openDrive } from "./open-drive";

const PAGE_DEFAULT = 200;
const PAGE_MAX = 500;
const SEARCH_MAX = 100;

/** A page of one folder. */
type Listing = {
  folder: NodeInfo | null;
  path: NodeInfo[];
  items: NodeInfo[];
  next: string | null;
};
type ListOptions = {
  parentId?: string | undefined;
  q?: string | undefined;
  cursor?: string | undefined;
  limit?: number | undefined;
};
type Page = { parentId: string; search: string; limit: number; offset: number };

const escapeLike = (text: string): string =>
  text.replaceAll(/[\\%_]/g, (character) => `\\${character}`);

/** Reads the whole number a cursor starts with; anything else starts at the first item. */
const toOffset = (cursor = ""): number =>
  Math.max(Number(/^\s*[+-]?\d+/.exec(cursor)?.[0] ?? 0), 0);

function toPage({ cursor, limit = PAGE_DEFAULT, parentId = "", q: text = "" }: ListOptions): Page {
  return {
    parentId,
    search: text.normalize("NFC").trim().toLowerCase().slice(0, SEARCH_MAX),
    limit: Math.min(Math.max(Math.trunc(limit) || PAGE_DEFAULT, 1), PAGE_MAX),
    offset: toOffset(cursor),
  };
}

/** The items of a page, and one more when there is a next page. */
async function loadItems(
  drive: DriveRow,
  { limit, offset, parentId, search }: Page,
): Promise<NodeRow[]> {
  const pattern = `%${escapeLike(search)}%`;
  const isListed = and(
    eq(driveNodes.workspaceId, drive.workspaceId),
    eq(driveNodes.driveId, drive.id),
    eq(driveNodes.parentId, parentId),
    search ? sql`${driveNodes.nameKey} LIKE ${pattern} ESCAPE '\\'` : undefined,
  );
  const foldersFirst = sql`CASE ${driveNodes.kind} WHEN 'folder' THEN 0 ELSE 1 END`;
  return db
    .select()
    .from(driveNodes)
    .where(isListed)
    .orderBy(foldersFirst, asc(driveNodes.nameKey), asc(driveNodes.id))
    .limit(limit + 1)
    .offset(offset);
}

/**
 * The items of one folder (the root when `parentId` is empty): folders first, then by name. `q` keeps the names that
 * contain it, in this folder only. A Viewer, Editor or Owner may list; anyone else gets 404.
 */
export async function listNodes(who: Who, driveId: string, options: ListOptions): Promise<Listing> {
  const { drive, role } = await openDrive(who, driveId);
  if (!can.read(role)) throw notFound();
  const page = toPage(options);
  const trail = await folderTrail(drive, page.parentId);
  const found = await loadItems(drive, page);
  const items = found.slice(0, page.limit);
  const creators = await loadCreators(who.workspaceId, [...trail, ...items]);
  const path = trail.map((folder) => toInfo(folder, creators));
  return {
    folder: path.at(-1) ?? null,
    path,
    items: items.map((item) => toInfo(item, creators)),
    next: found.length > page.limit ? String(page.offset + page.limit) : null,
  };
}
