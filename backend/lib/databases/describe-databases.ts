import { agents, agentTeams, databaseInstances } from "@schema";
import { and, eq, inArray } from "void/db";

import { db } from "@/server/database";

import type { DatabaseRow, InstanceRow, Role, Who } from "./access";
import { rolesFor } from "./roles-for";
import { usageOf } from "./usage-of";
import type { Usage } from "./usage-of";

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

async function loadInstances(
  { workspaceId }: Who,
  ids: string[],
): Promise<Map<string, InstanceRow>> {
  const { databaseId, workspaceId: workspace } = databaseInstances;
  const rows = await db
    .select()
    .from(databaseInstances)
    .where(and(eq(workspace, workspaceId), inArray(databaseId, ids)));
  return new Map(rows.map((row) => [row.databaseId, row]));
}

async function loadAgentNames({ workspaceId }: Who, ids: string[]): Promise<Map<string, string>> {
  const rows = await db
    .select({ id: agents.id, name: agents.displayName })
    .from(agents)
    .where(and(eq(agents.workspaceId, workspaceId), inArray(agents.id, ids)));
  return new Map(rows.map(({ id, name }) => [id, name]));
}

async function loadTeamNames({ workspaceId }: Who, ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const rows = await db
    .select({ id: agentTeams.id, name: agentTeams.name })
    .from(agentTeams)
    .where(and(eq(agentTeams.workspaceId, workspaceId), inArray(agentTeams.id, ids)));
  return new Map(rows.map(({ id, name }) => [id, name]));
}

function describeScope(
  { teamId }: DatabaseRow,
  teamNames: Map<string, string>,
): DatabaseInfo["scope"] {
  if (teamId === null) return { type: "personal", teamId: null, teamName: null };
  return { type: "team", teamId, teamName: teamNames.get(teamId) ?? "" };
}

const describeTimes = (row: DatabaseRow): Pick<DatabaseInfo, "createdAt" | "updatedAt"> => ({
  createdAt: row.createdAt.getTime(),
  updatedAt: row.updatedAt.getTime(),
});

/** The databases as the API shows them, with this caller's role; those without a role are left out. */
export async function describeDatabases(who: Who, rows: DatabaseRow[]): Promise<DatabaseInfo[]> {
  if (rows.length === 0) return [];
  const teamIds = new Set(rows.flatMap(({ teamId }) => (teamId === null ? [] : [teamId])));
  const creatorIds = new Set(rows.map((row) => row.creatorAgentId));
  const ids = rows.map(({ id }) => id);
  const [roles, instances, agentNames, teamNames] = await Promise.all([
    rolesFor(who, rows),
    loadInstances(who, ids),
    loadAgentNames(who, [...creatorIds]),
    loadTeamNames(who, [...teamIds]),
  ]);
  return rows.flatMap((row) => {
    const { creatorAgentId, description, id, name, status } = row;
    const role = roles.get(id);
    const instance = instances.get(id);
    if (!role || !instance) return [];
    return {
      id,
      name,
      description,
      status,
      scope: describeScope(row, teamNames),
      role,
      creator: { id: creatorAgentId, name: agentNames.get(creatorAgentId) ?? "" },
      storage: instance.status,
      usage: usageOf(instance),
      ...describeTimes(row),
    };
  });
}
