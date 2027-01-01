import type { repoEvents } from "@schema";

import { allAgentsId } from "@/lib/teams/rules";

import { isOwner } from "./is-owner";
import { memberTeamIds } from "./member-team-ids";
import type { RepoRow, Who } from "./model";

type EventRow = typeof repoEvents.$inferSelect;

/**
 * Which events of a repository this caller may see, for a repository the caller can open now: all of them for the owner; for anyone
 * else its creation and what is about them, or about a team they are in.
 */
export async function eventViewer(who: Who): Promise<(repo: RepoRow, event: EventRow) => boolean> {
  const teams =
    who.type === "agent"
      ? new Set([allAgentsId(who.workspaceId), ...(await memberTeamIds(who))])
      : new Set<string>();
  return (repo, event) => {
    if (event.action === "repo.created" || isOwner(who, repo)) return true;
    if (event.subjectType === who.type && event.subjectId === who.id) return true;
    return event.subjectType === "team" && teams.has(event.subjectId);
  };
}
