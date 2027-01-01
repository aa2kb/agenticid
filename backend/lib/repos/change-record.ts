import type { SQLWrapper } from "void/db";

import { auditEntry } from "../agents/audit-entry";
import type { Author } from "../agents/audit-entry";
import { eventInsert } from "./events";
import type { EventInput } from "./events";
import type { Who } from "./model";

const author = (who: Who): Author => ({
  workspaceId: who.workspaceId,
  actorType: who.type === "agent" ? "agent" : "member",
  actorId: who.id,
});

/** The repository's event and the workspace's audit row of one change. The audit log calls a first share "granted". */
export function changeRecord(who: Who, event: EventInput, at: Date): SQLWrapper[] {
  const audited = event.action === "repo.shared" ? "repo.access_granted" : event.action;
  return [eventInsert(who, event, at), auditEntry(author(who), audited, "repo", event.repoId, at)];
}
