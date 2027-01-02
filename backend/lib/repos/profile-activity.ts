import { repoEvents, repos } from "@schema";
import { and, desc, eq, inArray } from "void/db";
import type { SQL } from "void/db";

import { db } from "@/server/database";

import type { ActivityEvent } from "../agents/activity/activity-event";
import type { Caller } from "../teams/caller";
import { eventViewer } from "./event-viewer";
import type { RepoRow, Who } from "./model";
import { rolesFor } from "./roles-for";
import { shownEvents } from "./shown-events";
import type { ShownEvent } from "./shown-events";

const CAP = 1000;

const viewerOf = (caller: Caller): Who =>
  caller.agentId
    ? { workspaceId: caller.workspaceId, type: "agent", id: caller.agentId }
    : { workspaceId: caller.workspaceId, type: "user", id: caller.actorId };

const doneBy = (workspaceId: string, agentId: string): SQL | undefined =>
  and(
    eq(repoEvents.workspaceId, workspaceId),
    eq(repoEvents.actorType, "agent"),
    eq(repoEvents.actorId, agentId),
  );

/** The repositories these events are about that the viewer may open now, by id. */
async function openRepos(who: Who, agentId: string): Promise<Map<string, RepoRow>> {
  const touched = db
    .select({ id: repoEvents.repoId })
    .from(repoEvents)
    .where(doneBy(who.workspaceId, agentId));
  const found = await db
    .select()
    .from(repos)
    .where(and(eq(repos.workspaceId, who.workspaceId), inArray(repos.id, touched)));
  const roles = await rolesFor(who, found);
  return new Map(found.filter(({ id }) => roles.has(id)).map((repo) => [repo.id, repo]));
}

const profileEvent = (repo: RepoRow, event: ShownEvent): ActivityEvent => ({
  id: `repo:${event.id}`,
  type: "repo",
  action: event.action,
  title: `${event.title}: ${repo.name}`,
  at: event.at,
  actor: { type: "agent", id: event.actor.id, name: event.actor.name || null },
  source: `/v1/repos/${repo.id}`,
  detail: {
    repository: { id: repo.id, name: repo.name },
    ...(event.subject ? { subject: event.subject } : {}),
    ...(event.detail ? { detail: event.detail } : {}),
  },
});

/** Repository events on an agent's profile (All activity), as far as this viewer may see them. */
export async function repoProfileActivity(
  caller: Caller,
  agent: { id: string },
): Promise<ActivityEvent[]> {
  const who = viewerOf(caller);
  const rows = await db
    .select()
    .from(repoEvents)
    .where(doneBy(who.workspaceId, agent.id))
    .orderBy(desc(repoEvents.createdAt), desc(repoEvents.id))
    .limit(CAP);
  if (rows.length === 0) return [];
  const [open, maySee] = await Promise.all([openRepos(who, agent.id), eventViewer(who)]);
  const repoOf = new Map<string, RepoRow>();
  const visible = rows.filter((event) => {
    const repo = open.get(event.repoId);
    if (!repo || !maySee(repo, event)) return false;
    repoOf.set(event.id, repo);
    return true;
  });
  const shown = await shownEvents(who.workspaceId, visible);
  return shown.flatMap((event) => {
    const repo = repoOf.get(event.id);
    return repo ? [profileEvent(repo, event)] : [];
  });
}
