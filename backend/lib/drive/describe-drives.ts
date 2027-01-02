import { agents, driveBuckets } from "@schema";
import { and, eq, inArray } from "void/db";

import { db } from "@/server/database";

import type { BucketRow, DriveRow, Role, Who } from "./access";
import { rolesFor } from "./roles-for";

/** A drive as the API shows it to one agent. */
export type DriveInfo = {
  id: string;
  kind: "private" | "shared";
  name: string;
  role: Role;
  owner: { id: string; name: string };
  /** Whether its bucket exists yet. A private drive gets its bucket with the first file. */
  storage: BucketRow["status"];
  createdAt: number;
  updatedAt: number;
};

async function loadStorage(
  { workspaceId }: Who,
  rows: readonly DriveRow[],
): Promise<Map<string, DriveInfo["storage"]>> {
  const ids = rows.map((drive) => drive.id);
  const buckets = await db
    .select({ driveId: driveBuckets.driveId, status: driveBuckets.status })
    .from(driveBuckets)
    .where(and(eq(driveBuckets.workspaceId, workspaceId), inArray(driveBuckets.driveId, ids)));
  return new Map(buckets.map(({ driveId, status }) => [driveId, status]));
}

async function loadOwnerNames(
  { workspaceId }: Who,
  rows: readonly DriveRow[],
): Promise<Map<string, string>> {
  const ids = [...new Set(rows.map((drive) => drive.ownerAgentId))];
  const owners = await db
    .select({ id: agents.id, name: agents.displayName })
    .from(agents)
    .where(and(eq(agents.workspaceId, workspaceId), inArray(agents.id, ids)));
  return new Map(owners.map(({ id, name }) => [id, name]));
}

/** These drives as the API shows them, in the same order; a drive the agent has no role on is left out. */
export async function describeDrives(who: Who, rows: readonly DriveRow[]): Promise<DriveInfo[]> {
  if (rows.length === 0) return [];
  const roles = await rolesFor(who, rows);
  const [storage, names] = await Promise.all([loadStorage(who, rows), loadOwnerNames(who, rows)]);
  return rows.flatMap((drive) => {
    const role = roles.get(drive.id);
    if (!role) return [];
    return {
      id: drive.id,
      kind: drive.kind,
      name: drive.name,
      role,
      owner: { id: drive.ownerAgentId, name: names.get(drive.ownerAgentId) ?? "" },
      storage: storage.get(drive.id) ?? "provisioning",
      createdAt: drive.createdAt.getTime(),
      updatedAt: drive.updatedAt.getTime(),
    };
  });
}
