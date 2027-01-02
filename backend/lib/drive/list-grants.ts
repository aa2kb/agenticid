import { agents, agentTeams, driveGrants } from "@schema";
import { and, asc, eq } from "void/db";

import { db } from "@/server/database";

import type { DriveRow, Who } from "./access";
import type { GrantInfo, GrantRow } from "./grant-info";
import { openSharing } from "./open-sharing";

type Team = Pick<typeof agentTeams.$inferSelect, "id" | "name" | "kind" | "status">;
type Named = { id: string; name: string };
type Subjects = { names: ReadonlyMap<string, string>; teams: ReadonlyMap<string, Team> };

const loadGrants = async ({ id, workspaceId }: DriveRow): Promise<GrantRow[]> =>
  db
    .select()
    .from(driveGrants)
    .where(and(eq(driveGrants.workspaceId, workspaceId), eq(driveGrants.driveId, id)))
    .orderBy(asc(driveGrants.createdAt), asc(driveGrants.id));

const loadAgents = async (workspaceId: string): Promise<Named[]> =>
  db
    .select({ id: agents.id, name: agents.displayName })
    .from(agents)
    .where(eq(agents.workspaceId, workspaceId));

async function loadTeams(workspaceId: string): Promise<Team[]> {
  const { id, kind, name, status } = agentTeams;
  return db
    .select({ id, name, kind, status })
    .from(agentTeams)
    .where(eq(agentTeams.workspaceId, workspaceId));
}

function presentGrant(grant: GrantRow, { names, teams }: Subjects): GrantInfo {
  const team = teams.get(grant.subjectId);
  const details = { kind: team?.kind ?? "custom", archived: team?.status === "archived" };
  return {
    id: grant.id,
    subject: {
      type: grant.subjectType,
      id: grant.subjectId,
      name: names.get(grant.subjectId) ?? "",
      ...(grant.subjectType === "team" ? details : {}),
    },
    role: grant.role,
    createdAt: grant.createdAt.getTime(),
  };
}

/** The owner of a Shared Drive and everyone who was given access, oldest grant first. For the owner only. */
export async function listGrants(
  who: Who,
  driveId: string,
): Promise<{ owner: Named; grants: GrantInfo[] }> {
  const drive = await openSharing(who, driveId);
  const [rows, people, teams] = await Promise.all([
    loadGrants(drive),
    loadAgents(who.workspaceId),
    loadTeams(who.workspaceId),
  ]);
  const subjects = {
    names: new Map([...people, ...teams].map(({ id, name }) => [id, name])),
    teams: new Map(teams.map((team) => [team.id, team])),
  };
  const ownerName = subjects.names.get(drive.ownerAgentId) ?? "";
  return {
    owner: { id: drive.ownerAgentId, name: ownerName },
    grants: rows.map((grant) => presentGrant(grant, subjects)),
  };
}
