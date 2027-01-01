import { planningEvents } from "@schema";
import type { SQLWrapper } from "void/db";

import { db } from "@/server/database";

import { auditEntry } from "../agents/audit-entry";
import type { AuditTarget, Author } from "../agents/audit-entry";
import { newId } from "../ids";

type PlanningChange = {
  target: Extract<AuditTarget, "calendar_event" | "task_list" | "task">;
  action: string;
  subjectAgentId: string;
  recordId: string;
  at: Date;
};

/** The activity row and audit row of one Calendar or Tasks change; add both to the batch of the change. */
export function recordPlanning(author: Author, change: PlanningChange): SQLWrapper[] {
  const { target, action, subjectAgentId, recordId, at } = change;
  const calendar = target === "calendar_event";
  return [
    db.insert(planningEvents).values({
      id: newId("pe"),
      workspaceId: author.workspaceId,
      kind: calendar ? "calendar" : "tasks",
      action,
      actorType: author.actorType,
      actorId: author.actorId,
      subjectAgentId,
      recordId,
      createdAt: at,
    }),
    auditEntry(author, `${calendar ? "calendar" : "task"}.${action}`, target, recordId, at),
  ];
}
