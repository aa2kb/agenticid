import { auditLog } from "@schema";
import { desc, eq } from "void/db";

import type { AuditEntry } from "@/lib/console/types";
import { db } from "@/server/database";

import type { AuditRow } from "./audit/distinct-ids";
import { namesFor } from "./audit/names-for";
import type { Names } from "./audit/row-names";

const AUDIT_PAGE_SIZE = 50;

const actorLabel = (row: AuditRow, names: Names): string => {
  if (row.actorType === "system") return "system";
  const name = names.get(row.actorId);
  if (row.actorType === "member") return name ?? "a team member";
  return name ? `agent ${name}` : `agent ${row.actorId}`;
};

const targetLabel = (row: AuditRow, names: Names): string => {
  const type = { workspace: "team", api_key: "key" }[row.targetType] ?? row.targetType;
  const name = names.get(row.targetId);
  if (row.targetType === "message") return name ? `message “${name}”` : "message";
  return `${type} ${name ?? row.targetId}`;
};

/** The audit log of one workspace, newest first. Ids are shown as names (agents, people, teams, subjects). */
export async function listAudit(
  workspaceId: string,
  limit = AUDIT_PAGE_SIZE,
  offset = 0,
): Promise<AuditEntry[]> {
  const rows = await db
    .select()
    .from(auditLog)
    .where(eq(auditLog.workspaceId, workspaceId))
    .orderBy(desc(auditLog.createdAt), desc(auditLog.id))
    .limit(limit)
    .offset(offset);
  const names = await namesFor(workspaceId, rows);
  return rows.map((row) => ({
    id: row.id,
    at: row.createdAt.getTime(),
    action: row.action,
    actor: actorLabel(row, names),
    target: targetLabel(row, names),
  }));
}
