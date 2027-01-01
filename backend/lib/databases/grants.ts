/**
 * Sharing a database: grants of a role (Viewer, Commenter, Editor, Owner) to one agent, one agent team, All Agents
 * (every active agent), one person of the workspace (a member of its organization who has signed in), or the whole
 * workspace (every agent and every member), always inside the owning workspace. Only an Owner manages them. A database always keeps at least one Owner grant
 * (checked here for a clear answer, and by a trigger against races). Changes apply from the next request.
 */
import { agents, agentTeamMembers, agentTeams, databaseGrants, users, workspaces } from "@schema";
import { and, isNull, asc, eq, inArray, sql } from "void/db";

import { ALL_AGENTS_NAME, allAgentsId } from "@/lib/teams/rules";
import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import { auditEntry } from "../agents/audit-entry";
import { ApiProblem } from "../api/problem";
import { memberClerkIds } from "../clerk-orgs";
import { newId } from "../ids";
import { ensureAllAgents } from "../teams/model";
import { ROLES, need, openDatabase } from "./access";
import type { Role, Who } from "./access";
import { eventInsert } from "./events";

export type GrantInfo = {
  id: string;
  subject: {
    type: "agent" | "team" | "user" | "workspace";
    id: string;
    name: string;
    kind?: "custom" | "all_agents";
    archived?: boolean;
    email?: string;
  };
  role: Role;
  createdAt: number;
  updatedAt: number;
};
export type GrantInput = {
  subjectType: "agent" | "team" | "user" | "workspace";
  subjectId: string;
  role: Role;
};

async function ownerOnly(who: Who, databaseId: string) {
  const opened = await openDatabase(who, databaseId);
  need(opened.role, "owner", "Managing who has access");
  return opened;
}

const lastOwner = () =>
  new ApiProblem(
    409,
    "last_owner",
    "A database needs at least one Owner. Make someone else an Owner first",
  );
const isLastOwner = (error: unknown) =>
  String((error as Error)?.message ?? error).includes("last_owner") ||
  String((error as { cause?: unknown })?.cause ?? "").includes("last_owner");

const personName = (u: { email: string; first: string; last: string } | undefined) =>
  u ? [u.first, u.last].filter(Boolean).join(" ") || u.email : "";

async function present(
  who: Who,
  rows: (typeof databaseGrants.$inferSelect)[],
): Promise<GrantInfo[]> {
  const userIds = rows.filter((g) => g.subjectType === "user").map((g) => g.subjectId);
  const [people, teams, humans, [workspace]] = await Promise.all([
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
    userIds.length > 0
      ? db
          .select({
            id: users.id,
            email: users.email,
            first: users.firstName,
            last: users.lastName,
          })
          .from(users)
          .where(and(isNull(users.deletedAt), inArray(users.id, userIds)))
      : Promise.resolve([]),
    db
      .select({ id: workspaces.id, name: workspaces.name })
      .from(workspaces)
      .where(eq(workspaces.id, who.workspaceId))
      .limit(1),
  ]);
  const names = new Map([...people, ...teams].map((s) => [s.id, s.name]));
  const teamById = new Map(teams.map((t) => [t.id, t]));
  const humanById = new Map(humans.map((u) => [u.id, u]));
  return rows
    .filter((g) => g.subjectType !== "user" || humanById.has(g.subjectId))
    .map((g) => ({
      id: g.id,
      subject:
        g.subjectType === "user"
          ? {
              type: "user" as const,
              id: g.subjectId,
              name: personName(humanById.get(g.subjectId)),
              email: humanById.get(g.subjectId)?.email ?? "",
            }
          : g.subjectType === "workspace"
            ? { type: "workspace" as const, id: g.subjectId, name: workspace?.name ?? "" }
            : {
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
      updatedAt: g.updatedAt.getTime(),
    }));
}

const grantRows = (who: Who, databaseId: string) =>
  db
    .select()
    .from(databaseGrants)
    .where(
      and(
        eq(databaseGrants.workspaceId, who.workspaceId),
        eq(databaseGrants.databaseId, databaseId),
      ),
    )
    .orderBy(asc(databaseGrants.createdAt), asc(databaseGrants.id));

export async function listGrants(who: Who, databaseId: string): Promise<GrantInfo[]> {
  const { database } = await ownerOnly(who, databaseId);
  return present(who, await grantRows(who, database.id));
}

export async function getGrant(who: Who, databaseId: string, grantId: string): Promise<GrantInfo> {
  const grants = await listGrants(who, databaseId);
  const grant = grants.find((g) => g.id === grantId);
  if (!grant) throw new ApiProblem(404, "not_found", "Not found");
  return grant;
}

/** The teams the Owner may share with: All Agents first, then the active teams the Owner belongs to. */
async function pickableTeams(who: Who) {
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

/** The people of the workspace who can be given access: members of its organization who have signed in to AgenticID. */
async function memberPeople(who: Who) {
  const [workspace] = await db
    .select({ orgId: workspaces.clerkOrgId })
    .from(workspaces)
    .where(eq(workspaces.id, who.workspaceId))
    .limit(1);
  if (!workspace?.orgId) return [];
  let clerkIds: string[];
  try {
    clerkIds = await memberClerkIds(workspace.orgId);
  } catch {
    throw new ApiProblem(
      503,
      "members_unavailable",
      "The workspace members cannot be read right now. Try again in a moment",
    );
  }
  if (clerkIds.length === 0) return [];
  const rows = await db
    .select({ id: users.id, email: users.email, first: users.firstName, last: users.lastName })
    .from(users)
    .where(and(isNull(users.deletedAt), inArray(users.clerkUserId, clerkIds)));
  return rows
    .map((u) => ({ id: u.id, name: personName(u), email: u.email }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Active agents, workspace people, the whole workspace and the teams that can still be picked. */
export async function candidates(who: Who, databaseId: string) {
  await ownerOnly(who, databaseId);
  const [people, teams, humans, [workspace]] = await Promise.all([
    db
      .select({ id: agents.id, name: agents.displayName, slug: agents.slug })
      .from(agents)
      .where(and(eq(agents.workspaceId, who.workspaceId), eq(agents.status, "active")))
      .orderBy(asc(agents.displayName)),
    pickableTeams(who),
    memberPeople(who),
    db
      .select({ id: workspaces.id, name: workspaces.name })
      .from(workspaces)
      .where(eq(workspaces.id, who.workspaceId))
      .limit(1),
  ]);
  return {
    agents: people,
    teams,
    people: humans,
    workspace: { id: who.workspaceId, name: workspace?.name ?? "" },
  };
}

async function checkSubject(who: Who, input: GrantInput) {
  if (!ROLES.includes(input.role)) {
    throw new ApiProblem(422, "invalid_role", `role must be one of ${ROLES.join(", ")}`);
  }
  if (input.subjectType === "agent") {
    const [agent] = await db
      .select({ status: agents.status })
      .from(agents)
      .where(and(eq(agents.workspaceId, who.workspaceId), eq(agents.id, input.subjectId)))
      .limit(1);
    if (!agent || agent.status !== "active") {
      throw new ApiProblem(422, "invalid_subject", "Pick an active agent of this workspace");
    }
  } else if (input.subjectType === "user") {
    if (!(await memberPeople(who)).some((p) => p.id === input.subjectId)) {
      throw new ApiProblem(
        422,
        "invalid_subject",
        "Pick a member of this workspace who has signed in to AgenticID",
      );
    }
  } else if (input.subjectType === "workspace") {
    if (input.subjectId !== who.workspaceId) {
      throw new ApiProblem(422, "invalid_subject", "Pick this workspace");
    }
  } else if (!(await pickableTeams(who)).some((t) => t.id === input.subjectId)) {
    throw new ApiProblem(422, "invalid_subject", "Pick All Agents or an active team you belong to");
  }
}

/** Gives a role to an agent or team, or changes the role it already has. */
export async function putGrant(
  who: Who,
  databaseId: string,
  input: GrantInput,
): Promise<GrantInfo> {
  const { database } = await ownerOnly(who, databaseId);
  await checkSubject(who, input);
  const now = new Date();
  const [existing] = await db
    .select()
    .from(databaseGrants)
    .where(
      and(
        eq(databaseGrants.databaseId, database.id),
        eq(databaseGrants.subjectType, input.subjectType),
        eq(databaseGrants.subjectId, input.subjectId),
      ),
    )
    .limit(1);
  try {
    await atomic([
      db
        .insert(databaseGrants)
        .values({
          id: newId("dg"),
          workspaceId: who.workspaceId,
          databaseId: database.id,
          subjectType: input.subjectType,
          subjectId: input.subjectId,
          role: input.role,
          grantedByAgentId: who.agentId,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [databaseGrants.databaseId, databaseGrants.subjectType, databaseGrants.subjectId],
          set: { role: input.role, grantedByAgentId: who.agentId, updatedAt: now },
        }),
      auditEntry(
        { workspaceId: who.workspaceId, actorType: "agent", actorId: who.agentId },
        existing ? "database.access_changed" : "database.access_granted",
        "database",
        database.id,
        now,
      ),
      eventInsert(
        who,
        {
          databaseId: database.id,
          action: existing ? "database.access_changed" : "database.shared",
          detail: `${input.subjectType}:${input.subjectId}:${input.role}`,
        },
        now,
      ),
    ]);
  } catch (error) {
    if (isLastOwner(error)) throw lastOwner();
    throw error;
  }
  const grant = (await present(who, await grantRows(who, database.id))).find(
    (g) => g.subject.type === input.subjectType && g.subject.id === input.subjectId,
  );
  if (!grant) {
    throw new ApiProblem(409, "conflict", "Access changed while you were saving. Try again");
  }
  return grant;
}

async function ownerCountWithout(who: Who, databaseId: string, grantId: string) {
  const [row] = await db
    .select({ n: sql<number>`count(*)::integer` })
    .from(databaseGrants)
    .where(
      and(
        eq(databaseGrants.workspaceId, who.workspaceId),
        eq(databaseGrants.databaseId, databaseId),
        eq(databaseGrants.role, "owner"),
        sql`${databaseGrants.id} <> ${grantId}`,
      ),
    );
  return Number(row?.n ?? 0);
}

async function findGrant(who: Who, databaseId: string, grantId: string) {
  const [grant] = await db
    .select()
    .from(databaseGrants)
    .where(
      and(
        eq(databaseGrants.workspaceId, who.workspaceId),
        eq(databaseGrants.databaseId, databaseId),
        eq(databaseGrants.id, grantId),
      ),
    )
    .limit(1);
  if (!grant) throw new ApiProblem(404, "not_found", "Not found");
  return grant;
}

export async function updateGrant(
  who: Who,
  databaseId: string,
  grantId: string,
  input: { role: Role },
): Promise<GrantInfo> {
  const { database } = await ownerOnly(who, databaseId);
  if (!ROLES.includes(input.role)) {
    throw new ApiProblem(422, "invalid_role", `role must be one of ${ROLES.join(", ")}`);
  }
  const grant = await findGrant(who, database.id, grantId);
  if (
    grant.role === "owner" &&
    input.role !== "owner" &&
    (await ownerCountWithout(who, database.id, grantId)) === 0
  ) {
    throw lastOwner();
  }
  const now = new Date();
  try {
    await atomic([
      db
        .update(databaseGrants)
        .set({ role: input.role, grantedByAgentId: who.agentId, updatedAt: now })
        .where(
          and(eq(databaseGrants.workspaceId, who.workspaceId), eq(databaseGrants.id, grantId)),
        ),
      auditEntry(
        { workspaceId: who.workspaceId, actorType: "agent", actorId: who.agentId },
        "database.access_changed",
        "database",
        database.id,
        now,
      ),
      eventInsert(
        who,
        {
          databaseId: database.id,
          action: "database.access_changed",
          detail: `${grant.subjectType}:${grant.subjectId}:${input.role}`,
        },
        now,
      ),
    ]);
  } catch (error) {
    if (isLastOwner(error)) throw lastOwner();
    throw error;
  }
  return getGrant(who, database.id, grantId);
}

/** Removes one grant. Other grants of the same agent (through a team, say) stay as they are. */
export async function revokeGrant(
  who: Who,
  databaseId: string,
  grantId: string,
): Promise<{ id: string; revoked: true }> {
  const { database } = await ownerOnly(who, databaseId);
  const grant = await findGrant(who, database.id, grantId);
  if (grant.role === "owner" && (await ownerCountWithout(who, database.id, grantId)) === 0) {
    throw lastOwner();
  }
  const now = new Date();
  try {
    await atomic([
      db
        .delete(databaseGrants)
        .where(
          and(eq(databaseGrants.workspaceId, who.workspaceId), eq(databaseGrants.id, grantId)),
        ),
      auditEntry(
        { workspaceId: who.workspaceId, actorType: "agent", actorId: who.agentId },
        "database.access_removed",
        "database",
        database.id,
        now,
      ),
      eventInsert(
        who,
        {
          databaseId: database.id,
          action: "database.access_removed",
          detail: `${grant.subjectType}:${grant.subjectId}`,
        },
        now,
      ),
    ]);
  } catch (error) {
    if (isLastOwner(error)) throw lastOwner();
    throw error;
  }
  return { id: grantId, revoked: true };
}
