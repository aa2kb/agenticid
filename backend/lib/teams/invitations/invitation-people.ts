import { agentTeams, users } from "@schema";
import { and, eq, inArray } from "void/db";

import { db } from "@/server/database";

import { agentsById } from "../agents-by-id";
import type { AgentLite } from "../agents-by-id";
import type { Caller } from "../caller";
import { membershipsOf } from "../memberships-of";
import type { TeamRow } from "../team-row";
import type { InvitationRow } from "./invitation-info";

/** The teams and people a list of invitations names, and whether the caller leads each team. */
export type InvitationPeople = {
  teams: Map<string, TeamRow>;
  agents: Map<string, AgentLite>;
  /** The name of a person of the console, by user id. */
  persons: Map<string, string>;
  leads: (teamId: string) => boolean;
};

async function teamsById(workspaceId: string, ids: string[]): Promise<Map<string, TeamRow>> {
  const teams = await db
    .select()
    .from(agentTeams)
    .where(and(eq(agentTeams.workspaceId, workspaceId), inArray(agentTeams.id, ids)));
  return new Map(teams.map((team) => [team.id, team]));
}

async function personNames(ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const persons = await db
    .select({ id: users.id, email: users.email, first: users.firstName, last: users.lastName })
    .from(users)
    .where(inArray(users.id, ids));
  return new Map(
    persons.map(({ id, email, first, last }) => [id, `${first} ${last}`.trim() || email]),
  );
}

/** Everybody the invitations name, read once for the whole list. */
export async function invitationPeople(
  caller: Caller,
  rows: InvitationRow[],
): Promise<InvitationPeople> {
  const invitedBy = (type: InvitationRow["invitedByType"]): string[] =>
    rows.filter((row) => row.invitedByType === type).map((row) => row.invitedById);
  const [teams, agents, persons, memberships] = await Promise.all([
    teamsById(caller.workspaceId, [...new Set(rows.map((row) => row.teamId))]),
    agentsById(caller.workspaceId, [...rows.map((row) => row.agentId), ...invitedBy("agent")]),
    personNames(invitedBy("member")),
    membershipsOf(caller),
  ]);
  const led = new Set(
    memberships.filter(({ role }) => role !== "member").map(({ teamId }) => teamId),
  );
  return { teams, agents, persons, leads: (teamId) => caller.admin || led.has(teamId) };
}
