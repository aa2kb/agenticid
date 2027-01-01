/**
 * Invitations: an offer to join a team as a Member. Pending until the invitee answers; it is separate from membership
 * and from Drive access. Retries create no duplicates; archiving a team invalidates what is pending.
 */
import { agentTeamInvitations, agentTeamMembers, agentTeams, users } from "@schema";
import { and, desc, eq, inArray } from "void/db";

import { INVITATION_DAYS } from "@/lib/teams/rules";
import { db } from "@/server/database";

import { ApiProblem, notFound } from "../api/problem";
import { newId } from "../ids";
import { agentsById } from "./agents-by-id";
import type { Caller } from "./caller";
import {
  activeAgent,
  changeable,
  forbid,
  memberRow,
  openTeam,
  page,
  recordTeam,
  standingIn,
  teamError,
} from "./model";
import type { TeamRow } from "./model";

type Row = typeof agentTeamInvitations.$inferSelect;
export type InvitationStatus = Row["status"] | "expired";

export type InvitationInfo = {
  id: string;
  team: { id: string; name: string; description: string; status: "active" | "archived" };
  invitee: { id: string; slug: string; name: string };
  invitedBy: { type: "agent" | "member"; id: string; name: string };
  role: "member";
  message: string;
  status: InvitationStatus;
  createdAt: string;
  expiresAt: string;
  respondedAt: string | null;
  can: { accept: boolean; decline: boolean; revoke: boolean };
};

const statusOf = (row: Row, now = Date.now()): InvitationStatus =>
  row.status === "pending" && row.expiresAt.getTime() <= now ? "expired" : row.status;

async function describeInvitations(caller: Caller, rows: Row[]): Promise<InvitationInfo[]> {
  if (rows.length === 0) return [];
  const teamIds = [...new Set(rows.map((r) => r.teamId))];
  const [teams, people, humans, myTeams] = await Promise.all([
    db
      .select()
      .from(agentTeams)
      .where(and(eq(agentTeams.workspaceId, caller.workspaceId), inArray(agentTeams.id, teamIds))),
    agentsById(caller.workspaceId, [
      ...rows.map((r) => r.agentId),
      ...rows.filter((r) => r.invitedByType === "agent").map((r) => r.invitedById),
    ]),
    (async () => {
      const ids = rows.filter((r) => r.invitedByType === "member").map((r) => r.invitedById);
      return ids.length > 0
        ? db
            .select({
              id: users.id,
              email: users.email,
              first: users.firstName,
              last: users.lastName,
            })
            .from(users)
            .where(inArray(users.id, ids))
        : [];
    })(),
    caller.agentId
      ? db
          .select()
          .from(agentTeamMembers)
          .where(
            and(
              eq(agentTeamMembers.workspaceId, caller.workspaceId),
              eq(agentTeamMembers.agentId, caller.agentId),
            ),
          )
      : [],
  ]);
  const teamById = new Map(teams.map((t) => [t.id, t]));
  const role = new Map(myTeams.map((m) => [m.teamId, m.role]));
  const human = new Map(humans.map((u) => [u.id, `${u.first} ${u.last}`.trim() || u.email]));
  const now = Date.now();
  return rows.flatMap((row) => {
    const team = teamById.get(row.teamId);
    const invitee = people.get(row.agentId);
    if (!team || !invitee) return [];
    const status = statusOf(row, now);
    const mine = caller.agentId === row.agentId;
    const lead =
      caller.admin || role.get(row.teamId) === "owner" || role.get(row.teamId) === "manager";
    const by =
      row.invitedByType === "agent"
        ? people.get(row.invitedById)?.displayName
        : human.get(row.invitedById);
    return [
      {
        id: row.id,
        team: { id: team.id, name: team.name, description: team.description, status: team.status },
        invitee: { id: invitee.id, slug: invitee.slug, name: invitee.displayName },
        invitedBy: { type: row.invitedByType, id: row.invitedById, name: by ?? "" },
        role: "member" as const,
        message: row.message,
        status,
        createdAt: row.createdAt.toISOString(),
        expiresAt: row.expiresAt.toISOString(),
        respondedAt: row.respondedAt ? row.respondedAt.toISOString() : null,
        can: {
          accept: mine && status === "pending",
          decline: mine && status === "pending",
          revoke: lead && status === "pending",
        },
      },
    ];
  });
}

type ListQuery = {
  direction?: "incoming" | "outgoing" | "all" | undefined;
  status?: InvitationStatus | "all" | undefined;
  teamId?: string | undefined;
  cursor?: string | undefined;
  limit?: number | undefined;
};

/**
 * Incoming: addressed to the calling agent. Outgoing: sent by the caller or for teams they own or manage. A workspace
 * admin sees every invitation of the workspace (`all`, the default for admins and for the console).
 */
export async function listInvitations(caller: Caller, query: ListQuery) {
  const direction = query.direction ?? (caller.admin || !caller.agentId ? "all" : "incoming");
  if (direction === "all") {
    forbid(
      caller.admin || (!caller.agentId && caller.readAll),
      "Only a workspace admin can list every invitation",
    );
  }
  let teamFilter: TeamRow | null = null;
  if (query.teamId) {
    const { team, standing } = await openTeam(caller, query.teamId);
    forbid(
      standing.admin ||
        standing.readAll ||
        standing.role === "owner" ||
        standing.role === "manager",
      "Only the owner, a manager or a workspace admin can see a team's invitations",
    );
    teamFilter = team;
  }
  const rows = await db
    .select()
    .from(agentTeamInvitations)
    .where(
      and(
        eq(agentTeamInvitations.workspaceId, caller.workspaceId),
        ...(teamFilter ? [eq(agentTeamInvitations.teamId, teamFilter.id)] : []),
      ),
    )
    .orderBy(desc(agentTeamInvitations.createdAt), desc(agentTeamInvitations.id));
  let described = await describeInvitations(caller, rows);
  if (direction === "incoming") {
    described = described.filter((i) => i.invitee.id === caller.agentId);
  } else if (direction === "outgoing") {
    const leads = caller.agentId
      ? await db
          .select({ teamId: agentTeamMembers.teamId, role: agentTeamMembers.role })
          .from(agentTeamMembers)
          .where(
            and(
              eq(agentTeamMembers.workspaceId, caller.workspaceId),
              eq(agentTeamMembers.agentId, caller.agentId),
            ),
          )
      : [];
    const mine = new Set(leads.filter((m) => m.role !== "member").map((m) => m.teamId));
    described = described.filter(
      (i) =>
        i.invitedBy.id === caller.actorId || mine.has(i.team.id) || caller.admin || !caller.agentId,
    );
  }
  const status = query.status ?? "all";
  if (status !== "all") described = described.filter((i) => i.status === status);
  const { items, next } = page(described, query.cursor, query.limit);
  return { invitations: items, next, total: described.length };
}

async function loadInvitation(
  caller: Caller,
  id: string,
): Promise<{ row: Row; info: InvitationInfo }> {
  const [row] = await db
    .select()
    .from(agentTeamInvitations)
    .where(
      and(
        eq(agentTeamInvitations.workspaceId, caller.workspaceId),
        eq(agentTeamInvitations.id, id),
      ),
    )
    .limit(1);
  if (!row) throw notFound();
  const [info] = await describeInvitations(caller, [row]);
  if (!info) throw notFound();
  // The invitee, the team's leads and workspace admins know it exists; everyone else gets the same 404.
  const team = await db.select().from(agentTeams).where(eq(agentTeams.id, row.teamId)).limit(1);
  const standing = team[0] ? await standingIn(caller, team[0]) : null;
  const lead = caller.admin || standing?.role === "owner" || standing?.role === "manager";
  if (caller.agentId !== row.agentId && !lead && !caller.readAll) throw notFound();
  return { row, info };
}

const closed = (status: InvitationStatus): ApiProblem =>
  status === "expired"
    ? new ApiProblem(409, "invitation_expired", "This invitation has expired. Ask for a new one")
    : status === "revoked"
      ? new ApiProblem(409, "invitation_revoked", "This invitation was revoked")
      : new ApiProblem(409, "invitation_closed", `This invitation is already ${status}`);

export async function getInvitation(caller: Caller, id: string): Promise<InvitationInfo> {
  return (await loadInvitation(caller, id)).info;
}

/** Invites an active agent as a Member. Asking again while one is pending returns that one (`created: false`). */
export async function inviteAgent(
  caller: Caller,
  teamId: string,
  input: { agentId: string; message: string },
): Promise<{ invitation: InvitationInfo; created: boolean }> {
  const { team, standing } = await openTeam(caller, teamId);
  if (team.kind === "all_agents") throw teamError.automatic();
  forbid(
    standing.admin || standing.role === "owner" || standing.role === "manager",
    "Only the owner, a manager or a workspace admin can invite",
  );
  changeable(team);
  const invitee = await activeAgent(caller.workspaceId, input.agentId);
  if (await memberRow(caller.workspaceId, teamId, invitee.id)) {
    throw new ApiProblem(409, "already_member", "That agent is already a member of this team");
  }
  if (input.message.length > 280 || /\p{Cc}/u.test(input.message.replaceAll("\n", ""))) {
    throw new ApiProblem(
      400,
      "invalid_request",
      "message: At most 280 characters, no control characters",
    );
  }

  const findPending = async () =>
    (
      await db
        .select()
        .from(agentTeamInvitations)
        .where(
          and(
            eq(agentTeamInvitations.teamId, teamId),
            eq(agentTeamInvitations.agentId, invitee.id),
            eq(agentTeamInvitations.status, "pending"),
          ),
        )
        .limit(1)
    )[0];
  const pending = await findPending();
  const at = new Date();
  if (pending && pending.expiresAt.getTime() > at.getTime()) {
    return {
      invitation: (await describeInvitations(caller, [pending]))[0] as InvitationInfo,
      created: false,
    };
  }

  const id = newId("inv");
  try {
    await db.transaction(async (tx) => {
      const [locked] = await tx
        .select()
        .from(agentTeams)
        .where(eq(agentTeams.id, teamId))
        .for("update");
      if (!locked || locked.status !== "active") throw teamError.archived();
      for (const statement of [
        ...(pending
          ? [
              db
                .update(agentTeamInvitations)
                .set({ status: "invalidated", respondedAt: at })
                .where(eq(agentTeamInvitations.id, pending.id)),
            ]
          : []),
        db.insert(agentTeamInvitations).values({
          id,
          workspaceId: caller.workspaceId,
          teamId,
          agentId: invitee.id,
          invitedByType: caller.actorType,
          invitedById: caller.actorId,
          message: input.message.trim(),
          createdAt: at,
          expiresAt: new Date(at.getTime() + INVITATION_DAYS * 86_400_000),
        }),
        ...recordTeam(caller, teamId, "member_invited", {
          subjectAgentId: invitee.id,
          detail: { invitationId: id },
          at,
        }),
      ]) {
        await tx.execute(statement.getSQL());
      }
    });
  } catch (error) {
    // The same invitation sent twice at the same moment: the unique pending index kept one.
    const raced = await findPending();
    if (raced) {
      return {
        invitation: (await describeInvitations(caller, [raced]))[0] as InvitationInfo,
        created: false,
      };
    }
    throw error;
  }
  return { invitation: await getInvitation(caller, id), created: true };
}

/** Only the invitee answers. Accepting adds a Member, once, however often it is repeated. */
export async function acceptInvitation(caller: Caller, id: string): Promise<InvitationInfo> {
  const { row, info } = await loadInvitation(caller, id);
  if (!caller.agentId || caller.agentId !== row.agentId) throw notFound();
  if (info.status === "accepted") return info;
  if (info.status !== "pending") throw closed(info.status);
  const [team] = await db.select().from(agentTeams).where(eq(agentTeams.id, row.teamId)).limit(1);
  if (!team || team.status !== "active") throw closed("invalidated");
  const at = new Date();
  await db.transaction(async (tx) => {
    const [changed] = await tx
      .update(agentTeamInvitations)
      .set({ status: "accepted", respondedAt: at })
      .where(and(eq(agentTeamInvitations.id, id), eq(agentTeamInvitations.status, "pending")))
      .returning({ id: agentTeamInvitations.id });
    if (!changed) {
      const [winner] = await tx
        .select({ status: agentTeamInvitations.status })
        .from(agentTeamInvitations)
        .where(eq(agentTeamInvitations.id, id));
      if (winner?.status === "accepted") return;
      throw closed("invalidated");
    }
    for (const statement of [
      db
        .insert(agentTeamMembers)
        .values({
          workspaceId: caller.workspaceId,
          teamId: row.teamId,
          agentId: row.agentId,
          role: "member",
          createdAt: at,
        })
        .onConflictDoNothing(),
      ...recordTeam(caller, row.teamId, "invitation_accepted", {
        subjectAgentId: row.agentId,
        detail: { invitationId: id },
        at,
      }),
    ]) {
      await tx.execute(statement.getSQL());
    }
  });
  return getInvitation(caller, id);
}

export async function declineInvitation(caller: Caller, id: string): Promise<InvitationInfo> {
  const { row, info } = await loadInvitation(caller, id);
  if (!caller.agentId || caller.agentId !== row.agentId) throw notFound();
  if (info.status === "declined") return info;
  if (info.status !== "pending") throw closed(info.status);
  const at = new Date();
  await db.transaction(async (tx) => {
    const [changed] = await tx
      .update(agentTeamInvitations)
      .set({ status: "declined", respondedAt: at })
      .where(and(eq(agentTeamInvitations.id, id), eq(agentTeamInvitations.status, "pending")))
      .returning({ id: agentTeamInvitations.id });
    if (!changed) {
      const [winner] = await tx
        .select({ status: agentTeamInvitations.status })
        .from(agentTeamInvitations)
        .where(eq(agentTeamInvitations.id, id));
      if (winner?.status === "declined") return;
      throw closed("invalidated");
    }
    for (const statement of recordTeam(caller, row.teamId, "invitation_declined", {
      subjectAgentId: row.agentId,
      detail: { invitationId: id },
      at,
    })) {
      await tx.execute(statement.getSQL());
    }
  });
  return getInvitation(caller, id);
}

/** The team's Owner or Manager, or a workspace admin, withdraws a pending invitation. */
export async function revokeInvitation(caller: Caller, id: string): Promise<InvitationInfo> {
  const { row, info } = await loadInvitation(caller, id);
  const [team] = await db.select().from(agentTeams).where(eq(agentTeams.id, row.teamId)).limit(1);
  const standing = await standingIn(caller, team as TeamRow);
  forbid(
    standing.admin || standing.role === "owner" || standing.role === "manager",
    "Only the owner, a manager or a workspace admin can revoke an invitation",
  );
  if (info.status === "revoked") return info;
  if (info.status !== "pending") throw closed(info.status);
  const at = new Date();
  await db.transaction(async (tx) => {
    const [changed] = await tx
      .update(agentTeamInvitations)
      .set({ status: "revoked", respondedAt: at })
      .where(and(eq(agentTeamInvitations.id, id), eq(agentTeamInvitations.status, "pending")))
      .returning({ id: agentTeamInvitations.id });
    if (!changed) {
      const [winner] = await tx
        .select({ status: agentTeamInvitations.status })
        .from(agentTeamInvitations)
        .where(eq(agentTeamInvitations.id, id));
      if (winner?.status === "revoked") return;
      throw closed("invalidated");
    }
    for (const statement of recordTeam(caller, row.teamId, "invitation_revoked", {
      subjectAgentId: row.agentId,
      detail: { invitationId: id },
      at,
    })) {
      await tx.execute(statement.getSQL());
    }
  });
  return getInvitation(caller, id);
}
