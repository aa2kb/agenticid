/** The audit row of a change to agents or keys; add it to the same batch as the change. */
import { auditLog } from "@schema";

import { db } from "@/server/database";

import { newId } from "../ids";
import type { Actor } from "../keys/actor";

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

export const auditEntry = (
  { workspaceId, actorType, actorId }: Author,
  action: string,
  targetType: AuditTarget,
  targetId: string,
  at = new Date(),
) =>
  db.insert(auditLog).values({
    id: newId("au"),
    workspaceId,
    actorType,
    actorId,
    action,
    targetType,
    targetId,
    createdAt: at,
  });

/** For changes made through the agent API. */
export const auditByAgent = (
  actor: Actor,
  action: string,
  targetType: AuditTarget,
  targetId: string,
  at = new Date(),
) =>
  auditEntry(
    { workspaceId: actor.workspaceId, actorType: "agent", actorId: actor.agentId },
    action,
    targetType,
    targetId,
    at,
  );
