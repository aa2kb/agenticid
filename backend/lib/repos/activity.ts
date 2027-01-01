/**
 * Repository activity, built from `repo_events` and filtered at read time: an event shows only to a viewer who can open
 * that repository now. Sharing events show to the owner and to whoever they are about; token events to the owner and the
 * token's holder. Token values are never part of an event.
 */
import { agentTeamMembers, repoEvents, repos } from "@schema";
import { and, desc, eq, inArray } from "void/db";

import { allAgentsId } from "@/lib/teams/rules";
import { db } from "@/server/database";

import type { ActivityEvent } from "../agents/profile";
import type { Caller } from "../teams/caller";
import { page } from "../teams/model";
import { isOwner, namesOf, openRepo, refKey, rolesFor } from "./access";
import type { RepoRow, Subject, Who } from "./access";

const CAP = 1000;

const TITLES: Record<string, string> = {
  "repo.created": "Created repository",
  "repo.shared": "Granted repository access",
  "repo.access_changed": "Changed repository access",
  "repo.access_removed": "Removed repository access",
  "repo.token_created": "Created Git token",
  "repo.token_revoked": "Revoked Git token",
  "repo.token_disabled": "Git token disabled by an access change",
};

type EventRow = typeof repoEvents.$inferSelect;

const teamIdsOf = async (who: Who): Promise<Set<string>> =>
  who.type === "agent"
    ? new Set([
        allAgentsId(who.workspaceId),
        ...(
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
      ])
    : new Set<string>();

/** Whether this viewer of this repository may see the event. */
function visible(who: Who, repo: RepoRow, event: EventRow, teams: Set<string>): boolean {
  if (event.action === "repo.created" || isOwner(who, repo)) return true;
  if (event.subjectType === who.type && event.subjectId === who.id) return true;
  return event.subjectType === "team" && teams.has(event.subjectId);
}

async function shaped(who: Who, rows: EventRow[]) {
  const actorOf = (e: EventRow): Subject => ({
    type: e.actorType === "agent" ? "agent" : "user",
    id: e.actorId,
  });
  const subjectOf = (e: EventRow): Subject | null =>
    e.subjectType ? { type: e.subjectType as Subject["type"], id: e.subjectId } : null;
  const names = await namesOf(
    who.workspaceId,
    rows.flatMap((e) => [actorOf(e), ...(e.subjectType ? [subjectOf(e)!] : [])]),
  );
  const named = (s: Subject) => ({ ...s, name: names.get(refKey(s)) ?? "" });
  return rows.map((e) => {
    const subject = subjectOf(e);
    return {
      id: e.id,
      action: e.action,
      title: TITLES[e.action] ?? e.action,
      at: e.createdAt.toISOString(),
      actor: named(actorOf(e)),
      subject: subject ? named(subject) : null,
      detail: e.detail,
    };
  });
}

export async function repoActivity(
  who: Who,
  repoId: string,
  query: { cursor?: string | undefined; limit?: number | undefined },
) {
  const { repo } = await openRepo(who, repoId);
  const [rows, teams] = await Promise.all([
    db
      .select()
      .from(repoEvents)
      .where(and(eq(repoEvents.workspaceId, who.workspaceId), eq(repoEvents.repoId, repo.id)))
      .orderBy(desc(repoEvents.createdAt), desc(repoEvents.id))
      .limit(CAP),
    teamIdsOf(who),
  ]);
  const { items, next } = page(
    rows.filter((e) => visible(who, repo, e, teams)),
    query.cursor,
    query.limit,
    50,
  );
  return { events: await shaped(who, items), next };
}

/** Repository events on an agent's profile (All activity), as far as this viewer may see them. */
export async function repoProfileActivity(
  caller: Caller,
  agent: { id: string },
): Promise<ActivityEvent[]> {
  const who: Who = caller.agentId
    ? { workspaceId: caller.workspaceId, type: "agent", id: caller.agentId }
    : { workspaceId: caller.workspaceId, type: "user", id: caller.actorId };
  const rows = await db
    .select()
    .from(repoEvents)
    .where(
      and(
        eq(repoEvents.workspaceId, caller.workspaceId),
        eq(repoEvents.actorType, "agent"),
        eq(repoEvents.actorId, agent.id),
      ),
    )
    .orderBy(desc(repoEvents.createdAt), desc(repoEvents.id))
    .limit(CAP);
  if (rows.length === 0) return [];
  const found = await db
    .select()
    .from(repos)
    .where(
      and(
        eq(repos.workspaceId, caller.workspaceId),
        inArray(
          repos.id,
          db
            .select({ id: repoEvents.repoId })
            .from(repoEvents)
            .where(
              and(
                eq(repoEvents.workspaceId, caller.workspaceId),
                eq(repoEvents.actorType, "agent"),
                eq(repoEvents.actorId, agent.id),
              ),
            ),
        ),
      ),
    );
  const [roles, teams] = await Promise.all([rolesFor(who, found), teamIdsOf(who)]);
  const byId = new Map(found.map((r) => [r.id, r]));
  const shown = rows.filter((e) => {
    const repo = byId.get(e.repoId);
    return repo && roles.has(repo.id) && visible(who, repo, e, teams);
  });
  return (await shaped(who, shown)).map((e, i) => {
    const repo = byId.get(shown[i]!.repoId)!;
    return {
      id: `repo:${e.id}`,
      type: "repo" as const,
      action: e.action,
      title: `${e.title}: ${repo.name}`,
      at: e.at,
      actor: { type: "agent" as const, id: e.actor.id, name: e.actor.name || null },
      source: `/v1/repos/${repo.id}`,
      detail: {
        repository: { id: repo.id, name: repo.name },
        ...(e.subject ? { subject: e.subject } : {}),
        ...(e.detail ? { detail: e.detail } : {}),
      },
    };
  });
}
