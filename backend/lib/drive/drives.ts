/**
 * Drives: who may see what (roles), My Drive and Shared Drives, and their R2 buckets (provisioning).
 * Every function takes `Who` (the workspace and agent making the call) and refuses with 404 what that agent cannot see.
 */
import {
  agents,
  agentTeamMembers,
  agentTeams,
  driveBuckets,
  driveGrants,
  drives,
  workspaces,
} from "@schema";
import { and, asc, eq, inArray, ne, or, sql } from "void/db";

import { allAgentsId } from "@/lib/teams/rules";
import { readOnly } from "@/server/cutover";
import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import { auditEntry } from "../agents/audit-entry";
import { ApiProblem, notFound } from "../api/problem";
import { newId } from "../ids";
import { bucketStore } from "./current-store";
import { cleanName, DRIVE_NAME_MAX, logicalKey, physicalBucketName } from "./names";

export type Who = { workspaceId: string; agentId: string };
export type Role = "owner" | "editor" | "viewer";
export type DriveRow = typeof drives.$inferSelect;
export type BucketRow = typeof driveBuckets.$inferSelect;

export const PRIVATE_NAME = "My Drive";
export const MAX_SHARED_DRIVES_PER_AGENT = 50;

const RANK: Record<Role, number> = { viewer: 1, editor: 2, owner: 3 };
export const higher = (a: Role | null, b: Role | null): Role | null =>
  a && b ? (RANK[a] >= RANK[b] ? a : b) : (a ?? b);

/** What each role may do. */
export const can = {
  read: (role: Role) => RANK[role] >= RANK.viewer,
  write: (role: Role) => RANK[role] >= RANK.editor,
  manage: (role: Role) => role === "owner",
};

/** Active custom teams this agent belongs to; an archived team confers nothing. */
export const teamsOf = (who: Who) =>
  db
    .select({ id: agentTeamMembers.teamId })
    .from(agentTeamMembers)
    .innerJoin(
      agentTeams,
      and(
        eq(agentTeams.workspaceId, agentTeamMembers.workspaceId),
        eq(agentTeams.id, agentTeamMembers.teamId),
      ),
    )
    .where(
      and(
        eq(agentTeamMembers.workspaceId, who.workspaceId),
        eq(agentTeamMembers.agentId, who.agentId),
        eq(agentTeams.status, "active"),
      ),
    );

/**
 * The condition "a grant that applies to this agent": its own, one of an active team it is in, or the workspace's
 * All Agents team (every acting agent is an active agent, so it is in it).
 */
export const grantApplies = (who: Who) =>
  or(
    and(eq(driveGrants.subjectType, "agent"), eq(driveGrants.subjectId, who.agentId)),
    and(
      eq(driveGrants.subjectType, "team"),
      or(
        inArray(driveGrants.subjectId, teamsOf(who)),
        eq(driveGrants.subjectId, allAgentsId(who.workspaceId)),
      ),
    ),
  );

/** The role this agent has on each of these drives (direct and team grants coexist; the highest applies). */
export async function rolesFor(who: Who, rows: DriveRow[]): Promise<Map<string, Role>> {
  const roles = new Map<string, Role>();
  const shared = rows.filter((d) => d.kind === "shared" && d.ownerAgentId !== who.agentId);
  for (const d of rows) if (d.ownerAgentId === who.agentId) roles.set(d.id, "owner");
  if (shared.length > 0) {
    const grants = await db
      .select({ driveId: driveGrants.driveId, role: driveGrants.role })
      .from(driveGrants)
      .where(
        and(
          eq(driveGrants.workspaceId, who.workspaceId),
          inArray(
            driveGrants.driveId,
            shared.map((d) => d.id),
          ),
          grantApplies(who),
        ),
      );
    for (const g of grants) {
      roles.set(g.driveId, higher(roles.get(g.driveId) ?? null, g.role) ?? g.role);
    }
  }
  return roles;
}

export async function ensureTeamUuid(workspaceId: string): Promise<string> {
  const read = async (): Promise<string | null> =>
    (
      await db
        .select({ id: workspaces.teamUuid })
        .from(workspaces)
        .where(eq(workspaces.id, workspaceId))
        .limit(1)
    )[0]?.id ?? null;
  const existing = await read();
  if (existing) return existing;
  // Only ever fills an empty value (a trigger also refuses a change); a concurrent call leaves one winner.
  await db
    .update(workspaces)
    .set({ teamUuid: crypto.randomUUID() })
    .where(and(eq(workspaces.id, workspaceId), sql`${workspaces.teamUuid} IS NULL`));
  const filled = await read();
  if (!filled) throw new Error(`Workspace ${workspaceId} has no team UUID`);
  return filled;
}

/** The writes that create a drive and the row that maps it to its bucket (status provisioning, final physical name). */
async function createDriveBatch(who: Who, kind: "private" | "shared", name: string) {
  const teamUuid = await ensureTeamUuid(who.workspaceId);
  const bucketUuid = crypto.randomUUID();
  const now = new Date();
  const driveId = newId("drv");
  const bucketRow = {
    id: newId("db"),
    workspaceId: who.workspaceId,
    driveId,
    teamUuid,
    bucketUuid,
    logicalKey: logicalKey(teamUuid, bucketUuid),
    physicalName: physicalBucketName(teamUuid, bucketUuid),
    status: "provisioning" as const,
    attempts: 0,
    lastError: "",
    createdAt: now,
    updatedAt: now,
    readyAt: null,
  };
  const driveRow = {
    id: driveId,
    workspaceId: who.workspaceId,
    kind,
    name,
    ownerAgentId: who.agentId,
    createdAt: now,
    updatedAt: now,
  };
  await atomic([
    db.insert(drives).values(driveRow),
    db.insert(driveBuckets).values(bucketRow),
    auditEntry(
      { workspaceId: who.workspaceId, actorType: "agent", actorId: who.agentId },
      kind === "private" ? "drive.private_created" : "drive.created",
      "drive",
      driveId,
      now,
    ),
  ]);
  return { drive: driveRow, bucket: bucketRow };
}

/** The agent's private drive; created (without its bucket) on first use. Two first calls at once end with one drive. */
export async function privateDrive(who: Who): Promise<DriveRow> {
  const find = async () =>
    (
      await db
        .select()
        .from(drives)
        .where(
          and(
            eq(drives.workspaceId, who.workspaceId),
            eq(drives.ownerAgentId, who.agentId),
            eq(drives.kind, "private"),
          ),
        )
        .limit(1)
    )[0];
  const existing = await find();
  if (existing) return existing;
  try {
    return (await createDriveBatch(who, "private", PRIVATE_NAME)).drive;
  } catch (error) {
    const raced = await find();
    if (raced) return raced;
    throw error;
  }
}

export type DriveInfo = {
  id: string;
  kind: "private" | "shared";
  name: string;
  role: Role;
  owner: { id: string; name: string };
  /** Whether its bucket exists yet. A private drive gets its bucket with the first file. */
  storage: "ready" | "provisioning" | "failed";
  createdAt: number;
  updatedAt: number;
};

async function describe(who: Who, rows: DriveRow[]): Promise<DriveInfo[]> {
  if (rows.length === 0) return [];
  const roles = await rolesFor(who, rows);
  const [buckets, owners] = await Promise.all([
    db
      .select({ driveId: driveBuckets.driveId, status: driveBuckets.status })
      .from(driveBuckets)
      .where(
        and(
          eq(driveBuckets.workspaceId, who.workspaceId),
          inArray(
            driveBuckets.driveId,
            rows.map((d) => d.id),
          ),
        ),
      ),
    db
      .select({ id: agents.id, name: agents.displayName })
      .from(agents)
      .where(
        and(
          eq(agents.workspaceId, who.workspaceId),
          inArray(agents.id, [...new Set(rows.map((d) => d.ownerAgentId))]),
        ),
      ),
  ]);
  const status = new Map(buckets.map((b) => [b.driveId, b.status]));
  const names = new Map(owners.map((o) => [o.id, o.name]));
  return rows.flatMap((d) => {
    const role = roles.get(d.id);
    if (!role) return [];
    return [
      {
        id: d.id,
        kind: d.kind,
        name: d.name,
        role,
        owner: { id: d.ownerAgentId, name: names.get(d.ownerAgentId) ?? "" },
        storage: status.get(d.id) ?? "provisioning",
        createdAt: d.createdAt.getTime(),
        updatedAt: d.updatedAt.getTime(),
      },
    ];
  });
}

/** My Drive first, then every Shared Drive the agent owns or was given access to. */
export async function listDrives(who: Who): Promise<DriveInfo[]> {
  const mine = readOnly()
    ? (
        await db
          .select()
          .from(drives)
          .where(
            and(
              eq(drives.workspaceId, who.workspaceId),
              eq(drives.ownerAgentId, who.agentId),
              eq(drives.kind, "private"),
            ),
          )
          .limit(1)
      )[0]
    : await privateDrive(who);
  const granted = db
    .select({ id: driveGrants.driveId })
    .from(driveGrants)
    .where(and(eq(driveGrants.workspaceId, who.workspaceId), grantApplies(who)));
  const shared = await db
    .select()
    .from(drives)
    .where(
      and(
        eq(drives.workspaceId, who.workspaceId),
        eq(drives.kind, "shared"),
        or(eq(drives.ownerAgentId, who.agentId), inArray(drives.id, granted)),
      ),
    )
    .orderBy(asc(drives.name), asc(drives.id));
  return describe(who, mine ? [mine, ...shared] : shared);
}

/** One drive this agent may see, with its role and bucket; 404 otherwise. */
export async function openDrive(
  who: Who,
  driveId: string,
): Promise<{ drive: DriveRow; bucket: BucketRow; role: Role }> {
  const [drive] = await db
    .select()
    .from(drives)
    .where(and(eq(drives.workspaceId, who.workspaceId), eq(drives.id, driveId)))
    .limit(1);
  const role = drive && (await rolesFor(who, [drive])).get(drive.id);
  if (!drive || !role) throw notFound();
  const [bucket] = await db
    .select()
    .from(driveBuckets)
    .where(and(eq(driveBuckets.workspaceId, who.workspaceId), eq(driveBuckets.driveId, drive.id)))
    .limit(1);
  if (!bucket) throw notFound();
  return { drive, bucket, role };
}

export async function driveInfo(who: Who, driveId: string): Promise<DriveInfo> {
  const { drive } = await openDrive(who, driveId);
  const [info] = await describe(who, [drive]);
  if (!info) throw notFound();
  return info;
}

const message = (error: unknown): string =>
  (error instanceof Error ? error.message : "Unknown error").slice(0, 300);

/**
 * Makes sure the drive's bucket exists, then marks it ready. Safe to repeat and to run twice at once: every attempt
 * uses the stored physical name, R2 answers "already yours" for a bucket an earlier attempt created, and the drive is
 * marked ready only after R2 answered.
 */
export async function provision(bucket: BucketRow): Promise<void> {
  if (bucket.status === "ready") return;
  const store = bucketStore();
  if (!store) {
    throw new ApiProblem(
      503,
      "storage_unavailable",
      "Drive storage is not configured on this server",
    );
  }
  await db
    .update(driveBuckets)
    .set({ attempts: sql`${driveBuckets.attempts} + 1`, updatedAt: new Date() })
    .where(and(eq(driveBuckets.id, bucket.id), ne(driveBuckets.status, "ready")));
  try {
    await store.createBucket(bucket.physicalName);
  } catch (error) {
    await db
      .update(driveBuckets)
      .set({ status: "failed", lastError: message(error), updatedAt: new Date() })
      .where(and(eq(driveBuckets.id, bucket.id), ne(driveBuckets.status, "ready")));
    console.error(`Drive bucket ${bucket.id} could not be provisioned`, error);
    throw new ApiProblem(503, "drive_not_ready", "The drive's storage is not ready yet. Try again");
  }
  const now = new Date();
  await db
    .update(driveBuckets)
    .set({ status: "ready", lastError: "", readyAt: now, updatedAt: now })
    .where(and(eq(driveBuckets.id, bucket.id), ne(driveBuckets.status, "ready")));
}

/** Creates a Shared Drive owned by the agent and tries to provision its bucket; a failure leaves it retryable. */
export async function createSharedDrive(who: Who, rawName: string): Promise<DriveInfo> {
  const name = cleanName(rawName, DRIVE_NAME_MAX);
  if (!name.ok) throw new ApiProblem(400, "invalid_input", name.message);
  const owned = (
    await db
      .select({ id: drives.id })
      .from(drives)
      .where(
        and(
          eq(drives.workspaceId, who.workspaceId),
          eq(drives.ownerAgentId, who.agentId),
          eq(drives.kind, "shared"),
        ),
      )
  ).length;
  if (owned >= MAX_SHARED_DRIVES_PER_AGENT) {
    throw new ApiProblem(
      409,
      "drive_limit",
      `An agent can own ${MAX_SHARED_DRIVES_PER_AGENT} Shared Drives`,
    );
  }
  const { drive, bucket } = await createDriveBatch(who, "shared", name.name);
  await provision(bucket).catch((error) => {
    // The drive exists and is listed with its storage state; creating it did not fail.
    if (!(error instanceof ApiProblem)) throw error;
  });
  return driveInfo(who, drive.id);
}

/** Display metadata only: the bucket, the keys and the files never depend on the name. */
export async function renameDrive(who: Who, driveId: string, rawName: string): Promise<DriveInfo> {
  const { drive, role } = await openDrive(who, driveId);
  if (drive.kind === "private") {
    throw new ApiProblem(409, "private_drive", "My Drive keeps its name");
  }
  if (!can.manage(role)) {
    throw new ApiProblem(403, "forbidden", "Only the owner can rename a Shared Drive");
  }
  const name = cleanName(rawName, DRIVE_NAME_MAX);
  if (!name.ok) throw new ApiProblem(400, "invalid_input", name.message);
  const now = new Date();
  await atomic([
    db
      .update(drives)
      .set({ name: name.name, updatedAt: now })
      .where(and(eq(drives.workspaceId, who.workspaceId), eq(drives.id, drive.id))),
    auditEntry(
      { workspaceId: who.workspaceId, actorType: "agent", actorId: who.agentId },
      "drive.renamed",
      "drive",
      drive.id,
      now,
    ),
  ]);
  return driveInfo(who, drive.id);
}

/** Retries provisioning of a drive that is `provisioning` or `failed`. Owners and editors may; the result is the drive. */
export async function retryProvision(who: Who, driveId: string): Promise<DriveInfo> {
  const { bucket, role } = await openDrive(who, driveId);
  if (!can.write(role)) {
    throw new ApiProblem(403, "forbidden", "Only the owner or an editor can do that");
  }
  await provision(bucket);
  return driveInfo(who, driveId);
}

/** A bucket that is ready, provisioning it first when needed. For writes. */
export async function readyBucket(bucket: BucketRow): Promise<BucketRow> {
  await provision(bucket);
  return bucket;
}
