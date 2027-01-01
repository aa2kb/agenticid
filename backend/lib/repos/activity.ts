/**
 * Repository activity, built from `repo_events` and filtered at read time: an event shows only to a viewer who can open
 * that repository now. Sharing events show to the owner and to whoever they are about; token events to the owner and the
 * token's holder. Token values are never part of an event.
 */
import { repoEvents } from "@schema";
import { and, desc, eq } from "void/db";

import { db } from "@/server/database";

import { page } from "../teams/model";
import { eventViewer } from "./event-viewer";
import type { Who } from "./model";
import { openRepo } from "./open-repo";
import { shownEvents } from "./shown-events";
import type { ShownEvent } from "./shown-events";

const CAP = 1000;
const PAGE = 50;

/** What happened to one repository, newest first, as far as this caller may see it. */
export async function repoActivity(
  who: Who,
  repoId: string,
  query: { cursor?: string | undefined; limit?: number | undefined },
): Promise<{ events: ShownEvent[]; next: string | null }> {
  const { repo } = await openRepo(who, repoId);
  const [rows, maySee] = await Promise.all([
    db
      .select()
      .from(repoEvents)
      .where(and(eq(repoEvents.workspaceId, who.workspaceId), eq(repoEvents.repoId, repo.id)))
      .orderBy(desc(repoEvents.createdAt), desc(repoEvents.id))
      .limit(CAP),
    eventViewer(who),
  ]);
  const visible = rows.filter((event) => maySee(repo, event));
  const { items, next } = page(visible, query.cursor, query.limit, PAGE);
  return { events: await shownEvents(who.workspaceId, items), next };
}
