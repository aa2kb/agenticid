/** repo_events: what happened to a repository's sharing and tokens. Token values are never part of an event. */
import { repoEvents } from "@schema";
import type { SQLWrapper } from "void/db";

import { db } from "@/server/database";

import { newId } from "../ids";
import type { Subject, Who } from "./model";

export type RepoAction =
  | "repo.created"
  | "repo.shared"
  | "repo.access_changed"
  | "repo.access_removed"
  | "repo.token_created"
  | "repo.token_revoked"
  | "repo.token_disabled";

export type EventInput = {
  repoId: string;
  action: RepoAction;
  /** Who the event is about, for sharing and tokens. */
  subject?: Subject;
  /** A role or a token scope. */
  detail?: string;
};

/** The statement that records what `who` did; add it to the same transaction as the change. */
export const eventInsert = (who: Who, event: EventInput, at: Date): SQLWrapper =>
  db.insert(repoEvents).values({
    id: newId("rv"),
    workspaceId: who.workspaceId,
    repoId: event.repoId,
    action: event.action,
    actorType: who.type === "agent" ? "agent" : "member",
    actorId: who.id,
    subjectType: event.subject?.type ?? "",
    subjectId: event.subject?.id ?? "",
    detail: event.detail ?? "",
    createdAt: at,
  });
