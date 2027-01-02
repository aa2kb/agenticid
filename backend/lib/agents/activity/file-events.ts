import { driveNodes, drives } from "@schema";
import { and, desc, eq } from "void/db";

import { db } from "@/server/database";

import type { DriveRow } from "../../drive/access";
import { rolesFor } from "../../drive/roles-for";
import type { Caller } from "../../teams/caller";
import type { ActivityEvent } from "./activity-event";
import { holdsAdminKey } from "./holds-admin-key";
import { MAX_EVENTS } from "./max-events";

type Author = { id: string; displayName: string };
type FileRow = { file: typeof driveNodes.$inferSelect; drive: DriveRow };
/** A file with what the viewer may do with it. */
type SeenFile = FileRow & { hasRole: boolean };

async function filesBy(workspaceId: string, agentId: string): Promise<FileRow[]> {
  const ofDrive = and(
    eq(drives.workspaceId, driveNodes.workspaceId),
    eq(drives.id, driveNodes.driveId),
  );
  return db
    .select({ file: driveNodes, drive: drives })
    .from(driveNodes)
    .innerJoin(drives, ofDrive)
    .where(
      and(
        eq(driveNodes.workspaceId, workspaceId),
        eq(driveNodes.createdByAgentId, agentId),
        eq(driveNodes.kind, "file"),
      ),
    )
    .orderBy(desc(driveNodes.updatedAt))
    .limit(MAX_EVENTS);
}

/** The ids of these drives that the caller has a role on. */
async function openDrives(caller: Caller, rows: FileRow[]): Promise<Set<string>> {
  const { agentId, workspaceId } = caller;
  if (!agentId) return new Set();
  const found = new Map(rows.map(({ drive }) => [drive.id, drive]));
  const roles = await rolesFor({ workspaceId, agentId }, [...found.values()]);
  return new Set(roles.keys());
}

/** A private file can also be read with an explicit agent selector by a workspace Admin key. */
function isVisible(caller: Caller, { drive, hasRole }: SeenFile): boolean {
  if (drive.kind === "private") {
    return drive.ownerAgentId === caller.agentId || holdsAdminKey(caller);
  }
  return hasRole || caller.admin || caller.readAll;
}

/** The API path of a file, when the caller's key may open it. */
function sourceOf(
  caller: Caller,
  { file, drive, hasRole }: SeenFile,
  agentId: string,
): string | null {
  const path = `/v1/drives/${drive.id}/files/${file.id}`;
  if (hasRole) return path;
  const byAdmin = drive.kind === "private" && holdsAdminKey(caller);
  return byAdmin ? `${path}?agent=${agentId}` : null;
}

/** That the file was created and, when it changed since, edited. */
function eventsOf(
  { file, drive }: FileRow,
  author: Author,
  source: string | null,
): ActivityEvent[] {
  const event = (action: "created" | "edited", at: Date): ActivityEvent => ({
    type: "file",
    actor: { type: "agent", id: author.id, name: author.displayName },
    source,
    detail: {
      name: file.name,
      drive: { id: drive.id, name: drive.name, kind: drive.kind },
      contentType: file.contentType,
      sizeBytes: file.sizeBytes,
    },
    id: `file:${file.id}:${action}`,
    action,
    title: `${action === "created" ? "Created" : "Edited"} ${file.name}`,
    at: at.toISOString(),
  });
  const created = event("created", file.createdAt);
  const isEdited = file.updatedAt.getTime() > file.createdAt.getTime();
  return isEdited ? [created, event("edited", file.updatedAt)] : [created];
}

/** The files an agent created or edited, as far as the caller may know of them (names and times, a link only where it opens). */
export async function fileEvents(caller: Caller, agent: Author): Promise<ActivityEvent[]> {
  const rows = await filesBy(caller.workspaceId, agent.id);
  if (rows.length === 0) return [];
  const open = await openDrives(caller, rows);
  return rows
    .map((row) => ({ ...row, hasRole: open.has(row.drive.id) }))
    .filter((file) => isVisible(caller, file))
    .flatMap((file) => eventsOf(file, agent, sourceOf(caller, file, agent.id)));
}
