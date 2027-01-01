/** repo_events: what happened to a repository's sharing and tokens. Token values are never part of an event. */
import { repoEvents } from "@schema";

import { db } from "@/server/database";

import { newId } from "../ids";
import type { Who } from "./access";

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
  subjectType?: "agent" | "team" | "user";
  subjectId?: string;
  detail?: string;
};

export const eventInsert = (who: Who, e: EventInput, at = new Date()) =>
  db.insert(repoEvents).values({
    id: newId("rv"),
    workspaceId: who.workspaceId,
    repoId: e.repoId,
    action: e.action,
    actorType: who.type === "agent" ? "agent" : "member",
    actorId: who.id,
    subjectType: e.subjectType ?? "",
    subjectId: e.subjectId ?? "",
    detail: e.detail ?? "",
    createdAt: at,
  });

export const auditActor = (who: Who) => ({
  workspaceId: who.workspaceId,
  actorType: who.type === "agent" ? ("agent" as const) : ("member" as const),
  actorId: who.id,
});
