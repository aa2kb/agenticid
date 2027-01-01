/**
 * Databases: creating one (its D1 database, its owners), listing what the agent may see, renaming, archiving, and
 * the storage it uses. The D1 database of each one is provisioned retry-safely: its name derives from two immutable ids
 * and is stored, so a repeat finds what an earlier attempt created.
 */
import {
  agents,
  agentTeamMembers,
  agentTeams,
  databaseGrants,
  databaseInstances,
  databases,
} from "@schema";
import { and, asc, eq, inArray, ne, sql } from "void/db";

import { LIMITS } from "@/lib/databases/fields";
import { allAgentsId } from "@/lib/teams/rules";
import { readOnly } from "@/server/cutover";
import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import { auditEntry } from "../agents/audit-entry";
import { ApiProblem, notFound } from "../api/problem";
import { cleanName } from "../drive/names";
import { newId } from "../ids";
import { logFailure } from "../log-failure";
import { ensureAllAgents } from "../teams/model";
import { can, ensureTeamUuid, grantApplies, openDatabase, rolesFor } from "./access";
import type { DatabaseRow, InstanceRow, Opened, Role, Who } from "./access";
import { databaseStore } from "./current-store";
import { eventInsert, recordEvent } from "./events";
import { INSTALL } from "./install";
import { isCustomerInstance, physicalD1Name } from "./store";
import type { DatabaseStore } from "./store";

export const DATABASE_NAME_MAX = 80;
export const MAX_DATABASES_PER_AGENT = 50;

export type Usage = {
  /** Bytes the database file takes, as last measured; null when it has never been measured. */
  usedBytes: number | null;
  limitBytes: number;
  availableBytes: number | null;
  measuredAt: number | null;
  /** `measured`: fresh; `stale`: the last measurement is more than 10 minutes old or could not be renewed; `unavailable`: never measured. */
  state: "measured" | "stale" | "unavailable";
  /** Fraction of the limit used (0 to 1); null when unavailable. */
  ratio: number | null;
};

export type DatabaseInfo = {
  id: string;
  name: string;
  description: string;
  status: "active" | "archived";
  scope: { type: "personal" | "team"; teamId: string | null; teamName: string | null };
  role: Role;
  creator: { id: string; name: string };
  storage: "ready" | "provisioning" | "failed";
  usage: Usage;
  createdAt: number;
  updatedAt: number;
};

const FRESH_MS = 60_000;

export function usageOf(
  instance: Pick<InstanceRow, "sizeBytes" | "sizeMeasuredAt">,
  refreshFailed = false,
): Usage {
  const limitBytes = LIMITS.capacityBytes;
  if (instance.sizeBytes === null || instance.sizeMeasuredAt === null) {
    return {
      usedBytes: null,
      limitBytes,
      availableBytes: null,
      measuredAt: null,
      state: "unavailable",
      ratio: null,
    };
  }
  const age = Date.now() - instance.sizeMeasuredAt.getTime();
  return {
    usedBytes: instance.sizeBytes,
    limitBytes,
    availableBytes: Math.max(limitBytes - instance.sizeBytes, 0),
    measuredAt: instance.sizeMeasuredAt.getTime(),
    state: refreshFailed || age > 10 * 60_000 ? "stale" : "measured",
    ratio: Math.min(instance.sizeBytes / limitBytes, 1),
  };
}

const unavailable = (): ApiProblem =>
  new ApiProblem(503, "databases_unavailable", "Databases are not configured on this server");

export const storeOrThrow = (): DatabaseStore =>
  databaseStore() ??
  (() => {
    throw unavailable();
  })();

const message = (error: unknown): string =>
  (error instanceof Error ? error.message : "Unknown error").slice(0, 300);

/**
 * Makes sure the D1 database exists and has its schema, then marks it ready. Safe to repeat and to run twice at once:
 * every attempt uses the stored name (D1 answers with the database an earlier attempt made) and the schema statements
 * are all `IF NOT EXISTS`. A database is ready only after both steps.
 */
export async function provision(instance: InstanceRow): Promise<InstanceRow> {
  if (!isCustomerInstance(instance)) {
    throw new ApiProblem(503, "database_not_ready", "The database mapping is invalid");
  }
  if (instance.status === "ready" && instance.d1Uuid) return instance;
  const store = storeOrThrow();
  await db
    .update(databaseInstances)
    .set({ attempts: sql`${databaseInstances.attempts} + 1`, updatedAt: new Date() })
    .where(and(eq(databaseInstances.id, instance.id), ne(databaseInstances.status, "ready")));
  let uuid = instance.d1Uuid;
  try {
    if (!uuid) {
      uuid = (await store.create(instance.physicalName)).uuid;
      await db
        .update(databaseInstances)
        .set({ d1Uuid: uuid, updatedAt: new Date() })
        .where(
          and(eq(databaseInstances.id, instance.id), sql`${databaseInstances.d1Uuid} IS NULL`),
        );
    }
    await store.batch(uuid, INSTALL);
  } catch (error) {
    await db
      .update(databaseInstances)
      .set({ status: "failed", lastError: message(error), updatedAt: new Date() })
      .where(and(eq(databaseInstances.id, instance.id), ne(databaseInstances.status, "ready")));
    console.error(`Database ${instance.databaseId} could not be provisioned`, error);
    throw new ApiProblem(503, "database_not_ready", "The database is not ready yet. Try again");
  }
  const now = new Date();
  // A failure leaves it to the next usage request.
  const size = await store.size(uuid).catch(logFailure("A database could not be measured"));
  await db
    .update(databaseInstances)
    .set({
      status: "ready",
      lastError: "",
      readyAt: now,
      updatedAt: now,
      ...(size === null ? {} : { sizeBytes: size, sizeMeasuredAt: now }),
    })
    .where(and(eq(databaseInstances.id, instance.id), ne(databaseInstances.status, "ready")));
  const [fresh] = await db
    .select()
    .from(databaseInstances)
    .where(eq(databaseInstances.id, instance.id))
    .limit(1);
  return fresh!;
}

export type Ready = { store: DatabaseStore; uuid: string; opened: Opened };

/** A database whose D1 exists and whose schema is installed (provisioning it first when needed). For every data operation. */
export async function ready(opened: Opened): Promise<Ready> {
  const store = storeOrThrow();
  const instance =
    opened.instance.status === "ready" && opened.instance.d1Uuid
      ? opened.instance
      : await provision(opened.instance);
  if (!instance.d1Uuid) {
    throw new ApiProblem(503, "database_not_ready", "The database is not ready yet. Try again");
  }
  return { store, uuid: instance.d1Uuid, opened: { ...opened, instance } };
}

/** The writes that create a database, its mapping row and its first owner (plus the team's Editor grant when team-owned). */
async function createBatch(
  who: Who,
  name: string,
  description: string,
  team: { id: string } | null,
) {
  const teamUuid = await ensureTeamUuid(who.workspaceId);
  const instanceUuid = crypto.randomUUID();
  const now = new Date();
  const databaseId = newId("dbs");
  const row = {
    id: databaseId,
    workspaceId: who.workspaceId,
    teamId: team?.id ?? null,
    scopeKey: team?.id ?? `agent:${who.agentId}`,
    name,
    nameKey: name.toLowerCase(),
    description,
    creatorAgentId: who.agentId,
    status: "active" as const,
    createdAt: now,
    updatedAt: now,
    archivedAt: null,
  };
  const instance = {
    id: newId("di"),
    workspaceId: who.workspaceId,
    databaseId,
    teamUuid,
    instanceUuid,
    logicalKey: `${teamUuid}_${instanceUuid}`,
    physicalName: physicalD1Name(instanceUuid),
    d1Uuid: null,
    status: "provisioning" as const,
    attempts: 0,
    lastError: "",
    sizeBytes: null,
    sizeMeasuredAt: null,
    createdAt: now,
    updatedAt: now,
    readyAt: null,
  };
  const grant = (subjectType: "agent" | "team", subjectId: string, role: Role) => ({
    id: newId("dg"),
    workspaceId: who.workspaceId,
    databaseId,
    subjectType,
    subjectId,
    role,
    grantedByAgentId: who.agentId,
    createdAt: now,
    updatedAt: now,
  });
  await atomic([
    db.insert(databases).values(row),
    db.insert(databaseInstances).values(instance),
    db.insert(databaseGrants).values(grant("agent", who.agentId, "owner")),
    ...(team ? [db.insert(databaseGrants).values(grant("team", team.id, "editor"))] : []),
    auditEntry(
      { workspaceId: who.workspaceId, actorType: "agent", actorId: who.agentId },
      "database.created",
      "database",
      databaseId,
      now,
    ),
    eventInsert(who, { databaseId, action: "database.created", detail: name }, now),
  ]);
  return { row, instance };
}

export async function createDatabase(
  who: Who,
  input: { name: string; description?: string | undefined; teamId?: string | null | undefined },
): Promise<DatabaseInfo> {
  const name = cleanName(input.name, DATABASE_NAME_MAX);
  if (!name.ok) throw new ApiProblem(400, "invalid_input", name.message);
  let team: { id: string } | null = null;
  if (input.teamId) {
    await ensureAllAgents(who.workspaceId);
    if (input.teamId === allAgentsId(who.workspaceId)) {
      throw new ApiProblem(
        422,
        "invalid_team",
        "Pick a team of this workspace. Share with All Agents instead to open a database to everyone",
      );
    }
    const [member] = await db
      .select({ id: agentTeams.id })
      .from(agentTeams)
      .innerJoin(
        agentTeamMembers,
        and(
          eq(agentTeamMembers.workspaceId, agentTeams.workspaceId),
          eq(agentTeamMembers.teamId, agentTeams.id),
        ),
      )
      .where(
        and(
          eq(agentTeams.workspaceId, who.workspaceId),
          eq(agentTeams.id, input.teamId),
          eq(agentTeams.status, "active"),
          eq(agentTeamMembers.agentId, who.agentId),
        ),
      )
      .limit(1);
    if (!member) {
      throw new ApiProblem(
        422,
        "invalid_team",
        "Pick an active team of this workspace that you belong to",
      );
    }
    team = { id: member.id };
  }
  const scopeKey = team?.id ?? `agent:${who.agentId}`;
  const [same] = await db
    .select({ id: databases.id })
    .from(databases)
    .where(
      and(
        eq(databases.workspaceId, who.workspaceId),
        eq(databases.scopeKey, scopeKey),
        eq(databases.nameKey, name.name.toLowerCase()),
        eq(databases.status, "active"),
      ),
    )
    .limit(1);
  if (same) {
    throw new ApiProblem(
      409,
      "name_taken",
      `There is already a database called "${name.name}" in ${team ? "this team" : "your personal databases"}`,
    );
  }
  const owned = (
    await db
      .select({ id: databases.id })
      .from(databases)
      .where(
        and(
          eq(databases.workspaceId, who.workspaceId),
          eq(databases.creatorAgentId, who.agentId),
          eq(databases.status, "active"),
        ),
      )
  ).length;
  if (owned >= MAX_DATABASES_PER_AGENT) {
    throw new ApiProblem(
      409,
      "database_limit",
      `An agent can create ${MAX_DATABASES_PER_AGENT} databases`,
    );
  }
  let created;
  try {
    created = await createBatch(
      who,
      name.name,
      (input.description ?? "").trim().slice(0, 500),
      team,
    );
  } catch (error) {
    if (/UNIQUE/i.test(message(error))) {
      throw new ApiProblem(
        409,
        "name_taken",
        `There is already a database called "${name.name}" in ${team ? "this team" : "your personal databases"}`,
      );
    }
    throw error;
  }
  // The database exists even when its D1 could not be created right now: it is listed with its storage state and retried.
  await provision(created.instance as InstanceRow).catch((error) => {
    if (!(error instanceof ApiProblem)) throw error;
  });
  return databaseInfo(who, created.row.id);
}

async function describe(who: Who, rows: DatabaseRow[]): Promise<DatabaseInfo[]> {
  if (rows.length === 0) return [];
  const roles = await rolesFor(who, rows);
  const ids = rows.map((d) => d.id);
  const teamIds = [...new Set(rows.flatMap((d) => (d.teamId ? [d.teamId] : [])))];
  const [instances, people, teams] = await Promise.all([
    db
      .select()
      .from(databaseInstances)
      .where(
        and(
          eq(databaseInstances.workspaceId, who.workspaceId),
          inArray(databaseInstances.databaseId, ids),
        ),
      ),
    db
      .select({ id: agents.id, name: agents.displayName })
      .from(agents)
      .where(
        and(
          eq(agents.workspaceId, who.workspaceId),
          inArray(agents.id, [...new Set(rows.map((d) => d.creatorAgentId))]),
        ),
      ),
    teamIds.length > 0
      ? db
          .select({ id: agentTeams.id, name: agentTeams.name })
          .from(agentTeams)
          .where(and(eq(agentTeams.workspaceId, who.workspaceId), inArray(agentTeams.id, teamIds)))
      : Promise.resolve([]),
  ]);
  const instanceOf = new Map(instances.map((i) => [i.databaseId, i]));
  const names = new Map(people.map((p) => [p.id, p.name]));
  const teamNames = new Map(teams.map((t) => [t.id, t.name]));
  return rows.flatMap((d) => {
    const role = roles.get(d.id);
    const instance = instanceOf.get(d.id);
    if (!role || !instance) return [];
    return [
      {
        id: d.id,
        name: d.name,
        description: d.description,
        status: d.status,
        scope: {
          type: d.teamId ? ("team" as const) : ("personal" as const),
          teamId: d.teamId,
          teamName: d.teamId ? (teamNames.get(d.teamId) ?? "") : null,
        },
        role,
        creator: { id: d.creatorAgentId, name: names.get(d.creatorAgentId) ?? "" },
        storage: instance.status,
        usage: usageOf(instance),
        createdAt: d.createdAt.getTime(),
        updatedAt: d.updatedAt.getTime(),
      },
    ];
  });
}

/** Every database the agent has a role on (own, through a team, or through All Agents), by name. */
export async function listDatabases(
  who: Who,
  options: { archived?: boolean } = {},
): Promise<DatabaseInfo[]> {
  const granted = db
    .select({ id: databaseGrants.databaseId })
    .from(databaseGrants)
    .where(and(eq(databaseGrants.workspaceId, who.workspaceId), grantApplies(who)));
  const rows = await db
    .select()
    .from(databases)
    .where(
      and(
        eq(databases.workspaceId, who.workspaceId),
        eq(databases.status, options.archived ? "archived" : "active"),
        inArray(databases.id, granted),
      ),
    )
    .orderBy(asc(databases.name), asc(databases.id));
  return describe(who, rows);
}

export async function databaseInfo(
  who: Who,
  databaseId: string,
  options: { allowArchived?: boolean } = {},
): Promise<DatabaseInfo> {
  const { database } = await openDatabase(who, databaseId, options);
  const [info] = await describe(who, [database]);
  if (!info) throw notFound();
  return info;
}

export async function updateDatabase(
  who: Who,
  databaseId: string,
  input: { name?: string | undefined; description?: string | undefined },
): Promise<DatabaseInfo> {
  const { database, role } = await openDatabase(who, databaseId);
  if (!can.manage(role)) {
    throw new ApiProblem(403, "forbidden", "Only an owner can change the database's details");
  }
  const set: Partial<typeof databases.$inferInsert> = { updatedAt: new Date() };
  if (input.name !== undefined) {
    const name = cleanName(input.name, DATABASE_NAME_MAX);
    if (!name.ok) throw new ApiProblem(400, "invalid_input", name.message);
    const [same] = await db
      .select({ id: databases.id })
      .from(databases)
      .where(
        and(
          eq(databases.workspaceId, who.workspaceId),
          eq(databases.scopeKey, database.scopeKey),
          eq(databases.nameKey, name.name.toLowerCase()),
          eq(databases.status, "active"),
          ne(databases.id, database.id),
        ),
      )
      .limit(1);
    if (same) {
      throw new ApiProblem(
        409,
        "name_taken",
        `There is already a database called "${name.name}" in this scope`,
      );
    }
    set.name = name.name;
    set.nameKey = name.name.toLowerCase();
  }
  if (input.description !== undefined) set.description = input.description.trim().slice(0, 500);
  const at = set.updatedAt as Date;
  // Only display metadata changes: the D1 database, its id and its data stay as they are.
  await atomic([
    db
      .update(databases)
      .set(set)
      .where(and(eq(databases.workspaceId, who.workspaceId), eq(databases.id, database.id))),
    auditEntry(
      { workspaceId: who.workspaceId, actorType: "agent", actorId: who.agentId },
      "database.updated",
      "database",
      database.id,
      at,
    ),
    eventInsert(
      who,
      { databaseId: database.id, action: "database.updated", detail: set.name ?? database.name },
      at,
    ),
  ]);
  return databaseInfo(who, database.id);
}

/** Archiving hides the database from lists and blocks access; every record and its history stay in D1. */
export async function archiveDatabase(who: Who, databaseId: string): Promise<DatabaseInfo> {
  const { database, role } = await openDatabase(who, databaseId);
  if (!can.manage(role)) {
    throw new ApiProblem(403, "forbidden", "Only an owner can archive the database");
  }
  const now = new Date();
  await atomic([
    db
      .update(databases)
      .set({ status: "archived", archivedAt: now, updatedAt: now })
      .where(and(eq(databases.workspaceId, who.workspaceId), eq(databases.id, database.id))),
    auditEntry(
      { workspaceId: who.workspaceId, actorType: "agent", actorId: who.agentId },
      "database.archived",
      "database",
      database.id,
      now,
    ),
    eventInsert(
      who,
      { databaseId: database.id, action: "database.archived", detail: database.name },
      now,
    ),
  ]);
  return databaseInfo(who, database.id, { allowArchived: true });
}

/** Retries provisioning of a database whose D1 is `provisioning` or `failed` (owner or editor). */
export async function retryProvision(who: Who, databaseId: string): Promise<DatabaseInfo> {
  const opened = await openDatabase(who, databaseId);
  if (!can.write(opened.role)) {
    throw new ApiProblem(403, "forbidden", "Only an owner or an editor can do that");
  }
  await provision(opened.instance);
  return databaseInfo(who, databaseId);
}

/** The storage the database uses. Re-measures when the last measurement is older than a minute; says so when Cloudflare cannot answer. */
export async function usage(
  who: Who,
  databaseId: string,
  options: { force?: boolean } = {},
): Promise<Usage> {
  const { instance } = await openDatabase(who, databaseId);
  return refreshUsage(instance, options.force);
}

export async function refreshUsage(instance: InstanceRow, force = false): Promise<Usage> {
  if (!instance.d1Uuid || instance.status !== "ready") return usageOf(instance);
  const age = instance.sizeMeasuredAt ? Date.now() - instance.sizeMeasuredAt.getTime() : Infinity;
  if (!force && age < FRESH_MS) return usageOf(instance);
  const store = databaseStore();
  if (!store) return usageOf(instance, true);
  try {
    const bytes = await store.size(instance.d1Uuid);
    const now = new Date();
    if (!readOnly()) {
      await db
        .update(databaseInstances)
        .set({ sizeBytes: bytes, sizeMeasuredAt: now })
        .where(eq(databaseInstances.id, instance.id));
    }
    return usageOf({ sizeBytes: bytes, sizeMeasuredAt: now });
  } catch (error) {
    console.error(`Could not measure database ${instance.databaseId}`, error);
    return usageOf(instance, true);
  }
}

/** Refuses a write when the database has reached its capacity (the platform limit of one D1 database). */
export async function checkCapacity(instance: InstanceRow): Promise<void> {
  const known = instance.sizeBytes ?? 0;
  if (known < LIMITS.capacityBytes * 0.95) return;
  const fresh = await refreshUsage(instance, true);
  if (fresh.usedBytes !== null && fresh.usedBytes >= LIMITS.capacityBytes) {
    throw new ApiProblem(
      413,
      "database_full",
      "This database reached its storage limit of 10 GB. Archive rows you do not need or move them to another database",
    );
  }
}

export { recordEvent };
