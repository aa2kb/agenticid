/** The audit row of a change to agents or keys; add it to the same batch as the change. */
import { auditLog } from "@schema";
import type { SQLWrapper } from "void/db";

import { db } from "@/server/database";

import { newId } from "../ids";

export type AuditTarget =
  | "workspace"
  | "agent"
  | "api_key"
  | "drive"
  | "team"
  | "calendar_event"
  | "task_list"
  | "task"
  | "database"
  | "repo";

/** Who made the change, in which workspace. */
export type Author = { workspaceId: string; actorType: "agent" | "member"; actorId: string };

/** What was changed, and when (now, unless the change already has a time). */
type Changed = [targetType: AuditTarget, targetId: string, at?: Date];

/** The statement that writes one audit row. */
export function auditEntry(author: Author, action: string, ...changed: Changed): SQLWrapper {
  const { workspaceId, actorType, actorId } = author;
  const [targetType, targetId, createdAt = new Date()] = changed;
  return db.insert(auditLog).values({
    id: newId("au"),
    workspaceId,
    actorType,
    actorId,
    action,
    targetType,
    targetId,
    createdAt,
  });
}
