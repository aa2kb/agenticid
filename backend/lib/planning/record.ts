/** The activity row and audit row of one Calendar or Tasks change; add both to the batch of the change. */
import { planningEvents } from "@schema";

import { db } from "@/server/database";

import { auditEntry } from "../agents/audit-entry";
import type { AuditTarget } from "../agents/audit-entry";
import { newId } from "../ids";
import type { Caller } from "../teams/caller";

export type PlanningKind = "calendar" | "tasks";

export function recordPlanning(
  caller: Caller,
  opts: {
    kind: PlanningKind;
    action: string;
    subjectAgentId: string;
    recordId: string;
    target: AuditTarget;
    at: Date;
  },
) {
  return [
    db.insert(planningEvents).values({
      id: newId("pe"),
      workspaceId: caller.workspaceId,
      kind: opts.kind,
      action: opts.action,
      actorType: caller.actorType,
      actorId: caller.actorId,
      subjectAgentId: opts.subjectAgentId,
      recordId: opts.recordId,
      createdAt: opts.at,
    }),
    auditEntry(
      caller,
      `${opts.kind === "calendar" ? "calendar" : "task"}.${opts.action}`,
      opts.target,
      opts.recordId,
      opts.at,
    ),
  ] as const;
}
