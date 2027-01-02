import { agentTeams, users } from "@schema";
import { and, eq, inArray, isNull, sql } from "void/db";

import { db } from "@/server/database";

import { owners } from "../sharing";
import type { Principal } from "../sharing";
import { idsOf } from "./ids-of";
import type { Identity } from "./roster-of";

type Named = { id: string; name: string };

async function teamsNamed(workspaceId: string, ids: string[]): Promise<Named[]> {
  if (ids.length === 0) return [];
  return db
    .select({ id: agentTeams.id, name: agentTeams.name })
    .from(agentTeams)
    .where(and(eq(agentTeams.workspaceId, workspaceId), inArray(agentTeams.id, idsOf(ids))));
}

/** Only for IDs from the granted subjects and authorized repository owners, never a global user directory. */
async function usersNamed(ids: string[]): Promise<Named[]> {
  if (ids.length === 0) return [];
  return db
    .select({
      id: users.id,
      name: sql<string>`trim(${users.firstName} || ' ' || ${users.lastName})`,
    })
    .from(users)
    .where(and(isNull(users.deletedAt), inArray(users.id, idsOf(ids))));
}

/** Looks up who these are; the answer gives each one a name, also when nothing was found. */
export async function principalsFor(
  workspaceId: string,
  identities: Identity[],
): Promise<(identity: Identity) => Principal> {
  const ids = (type: Identity["type"]): string[] =>
    identities.filter((identity) => identity.type === type).map(({ id }) => id);
  const [found, teams, people] = await Promise.all([
    owners(workspaceId, ids("agent")),
    teamsNamed(workspaceId, ids("team")),
    usersNamed(ids("user")),
  ]);
  for (const team of teams) found.set(team.id, { type: "team", ...team, avatar: null });
  for (const { id, name } of people) {
    found.set(id, { type: "user", id, name: name || "Member", avatar: null });
  }
  return ({ type, id, name = "" }) => {
    const unnamed = type === "workspace" ? "Everyone" : "Member";
    return found.get(id) ?? { type, id, name: name || unnamed, avatar: null };
  };
}
