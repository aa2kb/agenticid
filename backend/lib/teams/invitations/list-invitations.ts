import { agentTeamInvitations } from "@schema";
import { and, desc, eq } from "void/db";

import { db } from "@/server/database";

import type { Caller } from "../caller";
import { membershipsOf } from "../memberships-of";
import { openTeam } from "../open-team";
import { pageOf } from "../page-of";
import { requireRole } from "../require-role";
import { teamError } from "../team-error";
import { describeInvitations } from "./describe-invitations";
import type { InvitationInfo, InvitationRow, InvitationStatus } from "./invitation-info";

type Direction = "incoming" | "outgoing" | "all";
type InvitationQuery = {
  direction?: Direction | undefined;
  status?: InvitationStatus | "all" | undefined;
  teamId?: string | undefined;
  cursor?: string | undefined;
  limit?: number | undefined;
};

function directionFor(caller: Caller, wanted: Direction | undefined): Direction {
  const direction = wanted ?? (caller.admin || !caller.agentId ? "all" : "incoming");
  const mayReadAll = caller.admin || (!caller.agentId && caller.readAll);
  if (direction === "all" && !mayReadAll) {
    throw teamError.forbidden("Only a workspace admin can list every invitation");
  }
  return direction;
}

/** Only the team's leads, workspace admins and the console's read-only members see who was invited to it. */
async function requireInvitationsOf(caller: Caller, teamId: string): Promise<void> {
  const { standing } = await openTeam(caller, teamId);
  if (standing.readAll) return;
  requireRole(
    standing,
    ["owner", "manager"],
    "Only the owner, a manager or a workspace admin can see a team's invitations",
  );
}

async function storedInvitations(
  workspaceId: string,
  teamId: string | undefined,
): Promise<InvitationRow[]> {
  return db
    .select()
    .from(agentTeamInvitations)
    .where(
      and(
        eq(agentTeamInvitations.workspaceId, workspaceId),
        teamId === undefined ? undefined : eq(agentTeamInvitations.teamId, teamId),
      ),
    )
    .orderBy(desc(agentTeamInvitations.createdAt), desc(agentTeamInvitations.id));
}

async function inDirection(
  caller: Caller,
  direction: Direction,
  invitations: InvitationInfo[],
): Promise<InvitationInfo[]> {
  if (direction === "incoming") {
    return invitations.filter(({ invitee }) => invitee.id === caller.agentId);
  }
  if (direction === "all" || caller.admin || !caller.agentId) return invitations;
  const memberships = await membershipsOf(caller);
  const led = new Set(
    memberships.filter(({ role }) => role !== "member").map(({ teamId }) => teamId),
  );
  return invitations.filter(
    ({ invitedBy, team }) => invitedBy.id === caller.actorId || led.has(team.id),
  );
}

/**
 * Incoming: addressed to the calling agent. Outgoing: sent by the caller or for teams they own or manage. A workspace
 * admin sees every invitation of the workspace (`all`, the default for admins and for the console).
 */
export async function listInvitations(
  caller: Caller,
  query: InvitationQuery,
): Promise<{ invitations: InvitationInfo[]; next: string | null; total: number }> {
  const direction = directionFor(caller, query.direction);
  const teamId = query.teamId === "" ? undefined : query.teamId;
  if (teamId !== undefined) await requireInvitationsOf(caller, teamId);
  const rows = await storedInvitations(caller.workspaceId, teamId);
  const shown = await inDirection(caller, direction, await describeInvitations(caller, rows));
  const status = query.status ?? "all";
  const kept = status === "all" ? shown : shown.filter((each) => each.status === status);
  const { items, next } = pageOf(kept, query);
  return { invitations: items, next, total: kept.length };
}
