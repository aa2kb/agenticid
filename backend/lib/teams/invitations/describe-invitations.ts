import type { Caller } from "../caller";
import type { InvitationInfo, InvitationRow, InvitationStatus } from "./invitation-info";
import { invitationPeople } from "./invitation-people";
import type { InvitationPeople } from "./invitation-people";

const statusAt = (row: InvitationRow, now: number): InvitationStatus =>
  row.status === "pending" && row.expiresAt.getTime() <= now ? "expired" : row.status;

/** The name of the agent or person who sent it; empty when they are gone. */
function senderName(row: InvitationRow, { agents, persons }: InvitationPeople): string {
  const { invitedByType, invitedById } = row;
  if (invitedByType === "agent") return agents.get(invitedById)?.displayName ?? "";
  return persons.get(invitedById) ?? "";
}

/** One invitation as the caller sees it; null when its team or its invitee no longer exists. */
function describeInvitation(
  caller: Caller,
  row: InvitationRow,
  people: InvitationPeople,
): InvitationInfo | null {
  const team = people.teams.get(row.teamId);
  const invitee = people.agents.get(row.agentId);
  if (!team || !invitee) return null;
  const status = statusAt(row, Date.now());
  const pending = status === "pending";
  const mine = pending && caller.agentId === row.agentId;
  return {
    id: row.id,
    team: { id: team.id, name: team.name, description: team.description, status: team.status },
    invitee: { id: invitee.id, slug: invitee.slug, name: invitee.displayName },
    invitedBy: { type: row.invitedByType, id: row.invitedById, name: senderName(row, people) },
    role: "member",
    message: row.message,
    status,
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    respondedAt: row.respondedAt ? row.respondedAt.toISOString() : null,
    can: { accept: mine, decline: mine, revoke: pending && people.leads(row.teamId) },
  };
}

/** Invitation rows as the caller sees them, with what they may do with each. */
export async function describeInvitations(
  caller: Caller,
  rows: InvitationRow[],
): Promise<InvitationInfo[]> {
  if (rows.length === 0) return [];
  const people = await invitationPeople(caller, rows);
  return rows.flatMap((row) => describeInvitation(caller, row, people) ?? []);
}
