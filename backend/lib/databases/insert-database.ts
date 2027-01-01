import { databaseGrants, databaseInstances, databases } from "@schema";
import type { SQLWrapper } from "drizzle-orm";

import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import { auditEntry } from "../agents/audit-entry";
import { newId } from "../ids";
import type { InstanceRow, Who } from "./access";
import { ensureTeamUuid } from "./ensure-team-uuid";
import { eventInsert } from "./event-insert";
import { physicalD1Name } from "./physical-name";

export type NewDatabase = {
  name: string;
  description: string;
  /** The team that owns it; null for a personal database. */
  teamId: string | null;
  scopeKey: string;
};
type Created = { id: string; at: Date };

function databaseInsert(who: Who, database: NewDatabase, { at, id }: Created): SQLWrapper {
  return db.insert(databases).values({
    id,
    workspaceId: who.workspaceId,
    teamId: database.teamId,
    scopeKey: database.scopeKey,
    name: database.name,
    nameKey: database.name.toLowerCase(),
    description: database.description,
    creatorAgentId: who.agentId,
    status: "active",
    createdAt: at,
    updatedAt: at,
    archivedAt: null,
  });
}

/** The mapping to the D1 database, which is made later under a name that never changes. */
async function planInstance({ workspaceId }: Who, { at, id }: Created): Promise<InstanceRow> {
  const teamUuid = await ensureTeamUuid(workspaceId);
  const instanceUuid = crypto.randomUUID();
  return {
    id: newId("di"),
    workspaceId,
    databaseId: id,
    teamUuid,
    instanceUuid,
    logicalKey: `${teamUuid}_${instanceUuid}`,
    physicalName: physicalD1Name(instanceUuid),
    d1Uuid: null,
    status: "provisioning",
    attempts: 0,
    lastError: "",
    sizeBytes: null,
    sizeMeasuredAt: null,
    createdAt: at,
    updatedAt: at,
    readyAt: null,
  };
}

/** The creator owns the database; the team that owns it, when there is one, may edit. */
function grantInserts(who: Who, teamId: string | null, { at, id }: Created): SQLWrapper[] {
  const granted = {
    workspaceId: who.workspaceId,
    databaseId: id,
    grantedByAgentId: who.agentId,
    createdAt: at,
    updatedAt: at,
  };
  const creator = { subjectType: "agent", subjectId: who.agentId, role: "owner" } as const;
  const owner = db.insert(databaseGrants).values({ id: newId("dg"), ...creator, ...granted });
  if (teamId === null) return [owner];
  const team = { subjectType: "team", subjectId: teamId, role: "editor" } as const;
  return [owner, db.insert(databaseGrants).values({ id: newId("dg"), ...team, ...granted })];
}

/** Writes a new database with its mapping row and its first grants, in one transaction. Answers with the mapping. */
export async function insertDatabase(who: Who, database: NewDatabase): Promise<InstanceRow> {
  const created = { id: newId("dbs"), at: new Date() };
  const instance = await planInstance(who, created);
  const { at, id: databaseId } = created;
  const author = {
    workspaceId: who.workspaceId,
    actorType: "agent",
    actorId: who.agentId,
  } as const;
  const event = { databaseId, action: "database.created", detail: database.name };
  await atomic([
    databaseInsert(who, database, created),
    db.insert(databaseInstances).values(instance),
    ...grantInserts(who, database.teamId, created),
    auditEntry(author, "database.created", "database", databaseId, at),
    eventInsert(who, event, at),
  ]);
  return instance;
}
