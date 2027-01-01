import { agents, agentTeams, users } from "@schema";
import { and, eq, inArray, isNull } from "void/db";

import { db } from "@/server/database";

import type { Subject } from "./model";
import { personName } from "./person-name";
import { refKey } from "./ref-key";

type Named = { id: string; name: string };

const agentNames = async (workspaceId: string, ids: string[]): Promise<Named[]> =>
  ids.length === 0
    ? []
    : db
        .select({ id: agents.id, name: agents.displayName })
        .from(agents)
        .where(and(eq(agents.workspaceId, workspaceId), inArray(agents.id, ids)));

const teamNames = async (workspaceId: string, ids: string[]): Promise<Named[]> =>
  ids.length === 0
    ? []
    : db
        .select({ id: agentTeams.id, name: agentTeams.name })
        .from(agentTeams)
        .where(and(eq(agentTeams.workspaceId, workspaceId), inArray(agentTeams.id, ids)));

async function personNames(ids: string[]): Promise<Named[]> {
  if (ids.length === 0) return [];
  const rows = await db
    .select({ id: users.id, email: users.email, first: users.firstName, last: users.lastName })
    .from(users)
    .where(and(isNull(users.deletedAt), inArray(users.id, ids)));
  return rows.map((row) => ({ id: row.id, name: personName(row) }));
}

/** Display names of agents, people and teams of one workspace, keyed by `refKey`. */
export async function namesOf(
  workspaceId: string,
  refs: readonly Subject[],
): Promise<Map<string, string>> {
  const idsOf = (type: Subject["type"]): string[] => [
    ...new Set(refs.filter((ref) => ref.type === type).map((ref) => ref.id)),
  ];
  const [agentRows, personRows, teamRows] = await Promise.all([
    agentNames(workspaceId, idsOf("agent")),
    personNames(idsOf("user")),
    teamNames(workspaceId, idsOf("team")),
  ]);
  const names = new Map<string, string>();
  for (const { id, name } of agentRows) names.set(refKey({ type: "agent", id }), name);
  for (const { id, name } of personRows) names.set(refKey({ type: "user", id }), name);
  for (const { id, name } of teamRows) names.set(refKey({ type: "team", id }), name);
  return names;
}
