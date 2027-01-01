import type { repoEvents } from "@schema";

import type { NamedSubject, Subject } from "./model";
import { namesOf } from "./names-of";
import { refKey } from "./ref-key";

type EventRow = typeof repoEvents.$inferSelect;

export type ShownEvent = {
  id: string;
  action: string;
  title: string;
  at: string;
  actor: NamedSubject;
  subject: NamedSubject | null;
  detail: string;
};

const TITLES: Record<string, string> = {
  "repo.created": "Created repository",
  "repo.shared": "Granted repository access",
  "repo.access_changed": "Changed repository access",
  "repo.access_removed": "Removed repository access",
  "repo.token_created": "Created Git token",
  "repo.token_revoked": "Revoked Git token",
  "repo.token_disabled": "Git token disabled by an access change",
};

const SUBJECT_TYPES = ["agent", "team", "user"] as const;

const actorOf = (event: EventRow): Subject => ({
  type: event.actorType === "agent" ? "agent" : "user",
  id: event.actorId,
});

/** Null for an event about the repository itself, such as its creation. */
function subjectOf(event: EventRow): Subject | null {
  const type = SUBJECT_TYPES.find((known) => known === event.subjectType);
  return type ? { type, id: event.subjectId } : null;
}

/** Events with the names of who did them and who they are about, in the order given. */
export async function shownEvents(
  workspaceId: string,
  rows: readonly EventRow[],
): Promise<ShownEvent[]> {
  const people = rows.flatMap((event) => {
    const subject = subjectOf(event);
    return subject ? [actorOf(event), subject] : [actorOf(event)];
  });
  const names = await namesOf(workspaceId, people);
  const named = (subject: Subject): NamedSubject => ({
    ...subject,
    name: names.get(refKey(subject)) ?? "",
  });
  return rows.map((event) => {
    const subject = subjectOf(event);
    return {
      id: event.id,
      action: event.action,
      title: TITLES[event.action] ?? event.action,
      at: event.createdAt.toISOString(),
      actor: named(actorOf(event)),
      subject: subject ? named(subject) : null,
      detail: event.detail,
    };
  });
}
