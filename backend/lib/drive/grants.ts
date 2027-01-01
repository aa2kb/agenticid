/**
 * Sharing a Shared Drive: grants for one agent or one agent team, and the transfer of ownership.
 * Only the owner manages grants and transfers. A drive always has exactly one owner, and the owner is never a grant.
 */
import { agents, agentTeamMembers, agentTeams, driveGrants, drives } from "@schema";
import { and, asc, eq, inArray, ne } from "void/db";

import { ALL_AGENTS_NAME, allAgentsId } from "@/lib/teams/rules";
import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import { auditEntry } from "../agents/audit-entry";
import { ApiProblem } from "../api/problem";
import { newId } from "../ids";
import { ensureAllAgents } from "../teams/ensure-all-agents";
import { can, driveInfo, openDrive } from "./drives";
import type { DriveInfo, Who } from "./drives";

export type GrantInfo = {
  id: string;
  subject: {
    type: "agent" | "team";
    id: string;
    name: string;
    kind?: "custom" | "all_agents";
    archived?: boolean;
  };
  role: "viewer" | "editor";
  createdAt: number;
};

async function ownerOnly(who: Who, driveId: string) {
  const opened = await openDrive(who, driveId);
  if (opened.drive.kind === "private") {
    throw new ApiProblem(409, "private_drive", "My Drive is private and cannot be shared");
  }
  if (!can.manage(opened.role)) {
    throw new ApiProblem(403, "forbidden", "Only the owner can manage who has access");
  }
  return opened;
}

export async function listGrants(
  who: Who,
  driveId: string,
): Promise<{ owner: { id: string; name: string }; grants: GrantInfo[] }> {
  const { drive } = await ownerOnly(who, driveId);
  const [rows, people, teams] = await Promise.all([
    db
      .select()
      .from(driveGrants)
      .where(and(eq(driveGrants.workspaceId, who.workspaceId), eq(driveGrants.driveId, drive.id)))
      .orderBy(asc(driveGrants.createdAt), asc(driveGrants.id)),
    db
      .select({ id: agents.id, name: agents.displayName })
      .from(agents)
      .where(eq(agents.workspaceId, who.workspaceId)),
    db
      .select({
        id: agentTeams.id,
        name: agentTeams.name,
        kind: agentTeams.kind,
        status: agentTeams.status,
      })
      .from(agentTeams)
      .where(eq(agentTeams.workspaceId, who.workspaceId)),
  ]);
  const names = new Map([...people, ...teams].map((s) => [s.id, s.name]));
  const teamById = new Map(teams.map((t) => [t.id, t]));
  return {
    owner: { id: drive.ownerAgentId, name: names.get(drive.ownerAgentId) ?? "" },
    grants: rows.map((g) => ({
      id: g.id,
      subject: {
        type: g.subjectType,
        id: g.subjectId,
        name: names.get(g.subjectId) ?? "",
        ...(g.subjectType === "team"
          ? {
              kind: teamById.get(g.subjectId)?.kind ?? "custom",
              archived: teamById.get(g.subjectId)?.status === "archived",
            }
          : {}),
      },
      role: g.role,
      createdAt: g.createdAt.getTime(),
    })),
  };
}

/** The teams the owner may share with: All Agents (first, automatic), then the active teams the owner belongs to. */
async function pickableTeams(
  who: Who,
): Promise<{ id: string; name: string; kind: "custom" | "all_agents"; label: string }[]> {
  await ensureAllAgents(who.workspaceId);
  const mine = await db
    .select({ id: agentTeamMembers.teamId })
    .from(agentTeamMembers)
    .where(
      and(
        eq(agentTeamMembers.workspaceId, who.workspaceId),
        eq(agentTeamMembers.agentId, who.agentId),
      ),
    );
  const rows = await db
    .select({ id: agentTeams.id, name: agentTeams.name, kind: agentTeams.kind })
    .from(agentTeams)
    .where(
      and(
        eq(agentTeams.workspaceId, who.workspaceId),
        eq(agentTeams.status, "active"),
        inArray(agentTeams.id, [allAgentsId(who.workspaceId), ...mine.map((m) => m.id)]),
      ),
    )
    .orderBy(asc(agentTeams.name));
  const labeled = rows.map((t) => ({
    ...t,
    label: t.kind === "all_agents" ? `${ALL_AGENTS_NAME} (automatic: every active agent)` : t.name,
  }));
  return [
    ...labeled.filter((t) => t.kind === "all_agents"),
    ...labeled.filter((t) => t.kind !== "all_agents"),
  ];
}

/** Agents and teams the owner can still pick: every active agent except the owner, and the teams above. */
export async function candidates(who: Who, driveId: string) {
  const { drive } = await ownerOnly(who, driveId);
  const [people, teams] = await Promise.all([
    db
      .select({ id: agents.id, name: agents.displayName, slug: agents.slug })
      .from(agents)
      .where(
        and(
          eq(agents.workspaceId, who.workspaceId),
          eq(agents.status, "active"),
          ne(agents.id, drive.ownerAgentId),
        ),
      )
      .orderBy(asc(agents.displayName)),
    pickableTeams(who),
  ]);
  return { agents: people, teams };
}

/** Gives one agent or one team Viewer or Editor access to the whole drive, or changes the role it already has. */
export async function putGrant(
  who: Who,
  driveId: string,
  input: { subjectType: "agent" | "team"; subjectId: string; role: "viewer" | "editor" },
): Promise<GrantInfo> {
  const { drive } = await ownerOnly(who, driveId);
  if (input.subjectType === "agent") {
    if (input.subjectId === drive.ownerAgentId) {
      throw new ApiProblem(409, "owner_has_access", "The owner already has full access");
    }
    const [agent] = await db
      .select({ id: agents.id, status: agents.status })
      .from(agents)
      .where(and(eq(agents.workspaceId, who.workspaceId), eq(agents.id, input.subjectId)))
      .limit(1);
    if (!agent || agent.status !== "active") {
      throw new ApiProblem(422, "invalid_subject", "Pick an active agent of this workspace");
    }
  } else {
    const teams = await pickableTeams(who);
    if (!teams.some((t) => t.id === input.subjectId)) {
      throw new ApiProblem(
        422,
        "invalid_subject",
        "Pick All Agents or an active team you belong to",
      );
    }
  }
  const now = new Date();
  await atomic([
    db
      .insert(driveGrants)
      .values({
        id: newId("gr"),
        workspaceId: who.workspaceId,
        driveId: drive.id,
        subjectType: input.subjectType,
        subjectId: input.subjectId,
        role: input.role,
        grantedByAgentId: who.agentId,
        createdAt: now,
      })
      .onConflictDoUpdate({
        target: [driveGrants.driveId, driveGrants.subjectType, driveGrants.subjectId],
        set: { role: input.role, grantedByAgentId: who.agentId },
      }),
    auditEntry(
      { workspaceId: who.workspaceId, actorType: "agent", actorId: who.agentId },
      "drive.access_granted",
      "drive",
      drive.id,
      now,
    ),
  ]);
  const { grants } = await listGrants(who, drive.id);
  const grant = grants.find(
    (g) => g.subject.type === input.subjectType && g.subject.id === input.subjectId,
  );
  if (!grant) {
    throw new ApiProblem(409, "conflict", "Access changed while you were saving. Try again");
  }
  return grant;
}

/** Removes one grant. Other grants of the same agent (through a team, say) stay as they are. */
export async function removeGrant(who: Who, driveId: string, grantId: string): Promise<void> {
  const { drive } = await ownerOnly(who, driveId);
  const [grant] = await db
    .select({ id: driveGrants.id })
    .from(driveGrants)
    .where(
      and(
        eq(driveGrants.workspaceId, who.workspaceId),
        eq(driveGrants.driveId, drive.id),
        eq(driveGrants.id, grantId),
      ),
    )
    .limit(1);
  if (!grant) throw new ApiProblem(404, "not_found", "Not found");
  const now = new Date();
  await atomic([
    db
      .delete(driveGrants)
      .where(
        and(
          eq(driveGrants.workspaceId, who.workspaceId),
          eq(driveGrants.driveId, drive.id),
          eq(driveGrants.id, grantId),
        ),
      ),
    auditEntry(
      { workspaceId: who.workspaceId, actorType: "agent", actorId: who.agentId },
      "drive.access_removed",
      "drive",
      drive.id,
      now,
    ),
  ]);
}

/**
 * Hands the drive to another agent of the workspace in one batch: the owner changes, the new owner's own grant is
 * dropped (the owner is never a grant), and the previous owner becomes Editor. Nothing in storage changes. If someone
 * else changed the owner at the same moment, the old owner's Editor grant (or the trigger that keeps the owner out of
 * the grants) makes the whole batch fail, and the answer is 409.
 */
export async function transferOwnership(
  who: Who,
  driveId: string,
  newOwnerId: string,
): Promise<DriveInfo> {
  const { drive } = await ownerOnly(who, driveId);
  if (newOwnerId === who.agentId) {
    throw new ApiProblem(409, "already_owner", "You already own this drive");
  }
  const [next] = await db
    .select({ id: agents.id, status: agents.status })
    .from(agents)
    .where(and(eq(agents.workspaceId, who.workspaceId), eq(agents.id, newOwnerId)))
    .limit(1);
  if (!next || next.status !== "active") {
    throw new ApiProblem(
      422,
      "invalid_owner",
      "Pick an active agent of this workspace. A team cannot own a drive",
    );
  }
  const now = new Date();
  try {
    await atomic([
      db
        .update(drives)
        .set({ ownerAgentId: newOwnerId, updatedAt: now })
        .where(
          and(
            eq(drives.workspaceId, who.workspaceId),
            eq(drives.id, drive.id),
            eq(drives.kind, "shared"),
            eq(drives.ownerAgentId, who.agentId),
          ),
        ),
      db
        .delete(driveGrants)
        .where(
          and(
            eq(driveGrants.workspaceId, who.workspaceId),
            eq(driveGrants.driveId, drive.id),
            eq(driveGrants.subjectType, "agent"),
            eq(driveGrants.subjectId, newOwnerId),
          ),
        ),
      db.insert(driveGrants).values({
        id: newId("gr"),
        workspaceId: who.workspaceId,
        driveId: drive.id,
        subjectType: "agent",
        subjectId: who.agentId,
        role: "editor",
        grantedByAgentId: who.agentId,
        createdAt: now,
      }),
      auditEntry(
        { workspaceId: who.workspaceId, actorType: "agent", actorId: who.agentId },
        "drive.ownership_transferred",
        "drive",
        drive.id,
        now,
      ),
    ]);
  } catch {
    throw new ApiProblem(
      409,
      "ownership_changed",
      "The owner changed while you were transferring. Reload and try again",
    );
  }
  return driveInfo(who, drive.id);
}
