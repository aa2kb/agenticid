/**
 * Sharing a repository: the owner gives Read or Write to one agent, one agent team (All Agents or an active team) or one
 * person of the workspace, and changes or removes it. Changes apply from the next request, native Git included: database
 * triggers revoke every Git token that then exceeds its owner's access.
 */
import { agents, agentTeamMembers, agentTeams, repoGrants, users, workspaces } from "@schema";
import { and, isNull, asc, eq, inArray } from "void/db";

import { ALL_AGENTS_NAME, allAgentsId } from "@/lib/teams/rules";
import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import { auditEntry } from "../agents/audit-entry";
import { ApiProblem, notFound } from "../api/problem";
import { memberClerkIds } from "../clerk-orgs";
import { newId } from "../ids";
import { ensureAllAgents } from "../teams/model";
import { GRANT_ROLES, namesOf, ownerOnly, personName, refKey } from "./access";
import type { GrantRole, GrantRow, RepoRow, Subject, Who } from "./access";
import { auditActor, eventInsert } from "./events";

export type Access = {
  id: string;
  subject: Subject & { name: string };
  role: GrantRole;
  createdAt: number;
  updatedAt: number;
};

async function present(who: Who, rows: GrantRow[]): Promise<Access[]> {
  const names = await namesOf(
    who.workspaceId,
    rows.map((g) => ({ type: g.subjectType, id: g.subjectId })),
  );
  return rows
    .filter((g) => g.subjectType !== "user" || names.has(refKey({ type: "user", id: g.subjectId })))
    .map((g) => ({
      id: g.id,
      subject: {
        type: g.subjectType,
        id: g.subjectId,
        name: names.get(refKey({ type: g.subjectType, id: g.subjectId })) ?? "",
      },
      role: g.role,
      createdAt: g.createdAt.getTime(),
      updatedAt: g.updatedAt.getTime(),
    }));
}

const grantRows = (repo: RepoRow) =>
  db
    .select()
    .from(repoGrants)
    .where(and(eq(repoGrants.workspaceId, repo.workspaceId), eq(repoGrants.repoId, repo.id)))
    .orderBy(asc(repoGrants.createdAt), asc(repoGrants.id));

export async function listAccess(who: Who, repoId: string) {
  const { repo } = await ownerOnly(who, repoId);
  const names = await namesOf(who.workspaceId, [{ type: repo.ownerType, id: repo.ownerId }]);
  return {
    owner: {
      type: repo.ownerType,
      id: repo.ownerId,
      name: names.get(refKey({ type: repo.ownerType, id: repo.ownerId })) ?? "",
    },
    access: await present(who, await grantRows(repo)),
  };
}

/** The teams the owner may share with: All Agents first; an agent picks among its own active teams, a person among all. */
async function pickableTeams(who: Who) {
  await ensureAllAgents(who.workspaceId);
  const inWorkspace = and(
    eq(agentTeams.workspaceId, who.workspaceId),
    eq(agentTeams.status, "active"),
  );
  const rows = await db
    .select({ id: agentTeams.id, name: agentTeams.name, kind: agentTeams.kind })
    .from(agentTeams)
    .where(inWorkspace)
    .orderBy(asc(agentTeams.name));
  const mine =
    who.type === "agent"
      ? new Set(
          (
            await db
              .select({ id: agentTeamMembers.teamId })
              .from(agentTeamMembers)
              .where(
                and(
                  eq(agentTeamMembers.workspaceId, who.workspaceId),
                  eq(agentTeamMembers.agentId, who.id),
                ),
              )
          ).map((m) => m.id),
        )
      : null;
  const picked = rows.filter(
    (t) => t.id === allAgentsId(who.workspaceId) || !mine || mine.has(t.id),
  );
  const labeled = picked.map((t) => ({
    id: t.id,
    name: t.kind === "all_agents" ? ALL_AGENTS_NAME : t.name,
    kind: t.kind,
  }));
  return [
    ...labeled.filter((t) => t.kind === "all_agents"),
    ...labeled.filter((t) => t.kind !== "all_agents"),
  ];
}

/** The members of the workspace's organization who have signed in to AgenticID. */
async function memberPeople(workspaceId: string) {
  const [workspace] = await db
    .select({ orgId: workspaces.clerkOrgId })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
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

/** Who the owner can share with: active agents, teams and people, without the owner. */
export async function candidates(who: Who, repoId: string) {
  const { repo } = await ownerOnly(who, repoId);
  const [agentRows, teams, people] = await Promise.all([
    db
      .select({ id: agents.id, name: agents.displayName, slug: agents.slug })
      .from(agents)
      .where(and(eq(agents.workspaceId, who.workspaceId), eq(agents.status, "active")))
      .orderBy(asc(agents.displayName)),
    pickableTeams(who),
    // Without Clerk, agents and teams can still be shared with.
    memberPeople(who.workspaceId).catch(() => []),
  ]);
  return {
    agents: agentRows.filter((a) => !(repo.ownerType === "agent" && a.id === repo.ownerId)),
    teams,
    people: people.filter((p) => !(repo.ownerType === "user" && p.id === repo.ownerId)),
  };
}

const invalidRole = () =>
  new ApiProblem(422, "invalid_role", `role must be one of ${GRANT_ROLES.join(", ")}`);

async function checkSubject(who: Who, repo: RepoRow, subject: Subject) {
  if (subject.type === repo.ownerType && subject.id === repo.ownerId) {
    throw new ApiProblem(422, "invalid_subject", "The owner already has full access");
  }
  if (subject.type === "agent") {
    const [agent] = await db
      .select({ status: agents.status })
      .from(agents)
      .where(and(eq(agents.workspaceId, who.workspaceId), eq(agents.id, subject.id)))
      .limit(1);
    if (!agent || agent.status !== "active") {
      throw new ApiProblem(422, "invalid_subject", "Pick an active agent of this workspace");
    }
  } else if (subject.type === "user") {
    if (!(await memberPeople(who.workspaceId)).some((p) => p.id === subject.id)) {
      throw new ApiProblem(
        422,
        "invalid_subject",
        "Pick a member of this workspace who has signed in to AgenticID",
      );
    }
  } else if (!(await pickableTeams(who)).some((t) => t.id === subject.id)) {
    throw new ApiProblem(
      422,
      "invalid_subject",
      who.type === "agent"
        ? "Pick All Agents or an active team you belong to"
        : "Pick All Agents or an active team",
    );
  }
}

const one = async (who: Who, repo: RepoRow, where: (g: GrantRow) => boolean): Promise<Access> => {
  const row = (await grantRows(repo)).find(where);
  if (!row) {
    throw new ApiProblem(409, "conflict", "Access changed while you were saving. Try again");
  }
  return (await present(who, [row]))[0]!;
};

/** Gives a role to an agent, team or person, or changes the role it already has. */
export async function share(
  who: Who,
  repoId: string,
  input: { subjectType: Subject["type"]; subjectId: string; role: GrantRole },
): Promise<Access> {
  const { repo } = await ownerOnly(who, repoId);
  if (!GRANT_ROLES.includes(input.role)) throw invalidRole();
  await checkSubject(who, repo, { type: input.subjectType, id: input.subjectId });
  const isSame = (g: GrantRow) =>
    g.subjectType === input.subjectType && g.subjectId === input.subjectId;
  const existing = (await grantRows(repo)).find(isSame);
  if (existing?.role === input.role) return (await present(who, [existing]))[0]!;
  const now = new Date();
  await atomic([
    db
      .insert(repoGrants)
      .values({
        id: newId("rg"),
        workspaceId: who.workspaceId,
        repoId: repo.id,
        subjectType: input.subjectType,
        subjectId: input.subjectId,
        role: input.role,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [repoGrants.repoId, repoGrants.subjectType, repoGrants.subjectId],
        set: { role: input.role, updatedAt: now },
      }),
    eventInsert(
      who,
      {
        repoId: repo.id,
        action: existing ? "repo.access_changed" : "repo.shared",
        subjectType: input.subjectType,
        subjectId: input.subjectId,
        detail: input.role,
      },
      now,
    ),
    auditEntry(
      auditActor(who),
      existing ? "repo.access_changed" : "repo.access_granted",
      "repo",
      repo.id,
      now,
    ),
  ]);
  return one(who, repo, isSame);
}

async function findGrant(repo: RepoRow, grantId: string) {
  const [grant] = await db
    .select()
    .from(repoGrants)
    .where(
      and(
        eq(repoGrants.workspaceId, repo.workspaceId),
        eq(repoGrants.repoId, repo.id),
        eq(repoGrants.id, grantId),
      ),
    )
    .limit(1);
  if (!grant) throw notFound();
  return grant;
}

export async function updateAccess(
  who: Who,
  repoId: string,
  grantId: string,
  input: { role: GrantRole },
): Promise<Access> {
  const { repo } = await ownerOnly(who, repoId);
  if (!GRANT_ROLES.includes(input.role)) throw invalidRole();
  const grant = await findGrant(repo, grantId);
  if (grant.role === input.role) return (await present(who, [grant]))[0]!;
  const now = new Date();
  await atomic([
    db
      .update(repoGrants)
      .set({ role: input.role, updatedAt: now })
      .where(and(eq(repoGrants.workspaceId, who.workspaceId), eq(repoGrants.id, grant.id))),
    eventInsert(
      who,
      {
        repoId: repo.id,
        action: "repo.access_changed",
        subjectType: grant.subjectType,
        subjectId: grant.subjectId,
        detail: input.role,
      },
      now,
    ),
    auditEntry(auditActor(who), "repo.access_changed", "repo", repo.id, now),
  ]);
  return one(who, repo, (g) => g.id === grant.id);
}

/** Removes one grant. Access from another grant, such as through a team, stays. */
export async function removeAccess(
  who: Who,
  repoId: string,
  grantId: string,
): Promise<{ id: string; revoked: true }> {
  const { repo } = await ownerOnly(who, repoId);
  const grant = await findGrant(repo, grantId);
  const now = new Date();
  await atomic([
    db
      .delete(repoGrants)
      .where(and(eq(repoGrants.workspaceId, who.workspaceId), eq(repoGrants.id, grant.id))),
    eventInsert(
      who,
      {
        repoId: repo.id,
        action: "repo.access_removed",
        subjectType: grant.subjectType,
        subjectId: grant.subjectId,
      },
      now,
    ),
    auditEntry(auditActor(who), "repo.access_removed", "repo", repo.id, now),
  ]);
  return { id: grant.id, revoked: true };
}
