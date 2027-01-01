/** The audit log of one workspace, newest first. Ids are shown as names (agents, people, teams, subjects). */
import { agents, apiKeys, auditLog, messages, users, workspaces } from "@schema";
import { and, desc, eq, inArray } from "void/db";

import type { AuditEntry } from "@/lib/console/types";
import { db } from "@/server/database";

export const AUDIT_PAGE_SIZE = 50;

type Row = typeof auditLog.$inferSelect;
type Names = Map<string, string>;

const SUBJECT_MAX = 60;

const ids = (rows: Row[], pick: (r: Row) => string | null): string[] => [
  ...new Set(rows.map(pick).filter((id): id is string => Boolean(id))),
];

/** Names for the ids that appear in these rows. Anything deleted or unknown is simply missing: the id is shown then. */
async function namesFor(workspaceId: string, rows: Row[]): Promise<Names> {
  const names: Names = new Map();
  const agentIds = ids(rows, (r) =>
    r.actorType === "agent" ? r.actorId : r.targetType === "agent" ? r.targetId : null,
  );
  const keyIds = ids(rows, (r) => (r.targetType === "api_key" ? r.targetId : null));
  const userIds = ids(rows, (r) => (r.actorType === "member" ? r.actorId : null));
  const messageIds = ids(rows, (r) => (r.targetType === "message" ? r.targetId : null));
  const keys =
    keyIds.length > 0
      ? await db
          .select({ id: apiKeys.id, agentId: apiKeys.agentId, prefix: apiKeys.prefix })
          .from(apiKeys)
          .where(and(eq(apiKeys.workspaceId, workspaceId), inArray(apiKeys.id, keyIds)))
      : [];
  const allAgentIds = [...new Set([...agentIds, ...keys.map((k) => k.agentId)])];
  const [agentRows, userRows, messageRows, [workspace]] = await Promise.all([
    allAgentIds.length > 0
      ? db
          .select({ id: agents.id, name: agents.displayName })
          .from(agents)
          .where(and(eq(agents.workspaceId, workspaceId), inArray(agents.id, allAgentIds)))
      : [],
    userIds.length > 0
      ? db
          .select({
            id: users.id,
            email: users.email,
            first: users.firstName,
            last: users.lastName,
          })
          .from(users)
          .where(inArray(users.id, userIds))
      : [],
    messageIds.length > 0
      ? db
          .select({ id: messages.id, subject: messages.subject })
          .from(messages)
          .where(and(eq(messages.workspaceId, workspaceId), inArray(messages.id, messageIds)))
      : [],
    db.select({ name: workspaces.name }).from(workspaces).where(eq(workspaces.id, workspaceId)),
  ]);
  const agentNames = new Map(agentRows.map((a) => [a.id, a.name]));
  agentNames.forEach((name, id) => names.set(id, name));
  for (const u of userRows) names.set(u.id, `${u.first} ${u.last}`.trim() || u.email);
  for (const m of messageRows) {
    names.set(
      m.id,
      m.subject.length > SUBJECT_MAX ? `${m.subject.slice(0, SUBJECT_MAX)}…` : m.subject,
    );
  }
  for (const k of keys) names.set(k.id, `${k.prefix}… (${agentNames.get(k.agentId) ?? k.agentId})`);
  if (workspace) names.set(workspaceId, workspace.name);
  return names;
}

const actorLabel = (r: Row, names: Names): string => {
  if (r.actorType === "system") return "system";
  const name = names.get(r.actorId);
  if (r.actorType === "member") return name ?? "a team member";
  return name ? `agent ${name}` : `agent ${r.actorId}`;
};

const targetLabel = (r: Row, names: Names): string => {
  const type = { workspace: "team", api_key: "key" }[r.targetType] ?? r.targetType;
  const name = names.get(r.targetId);
  if (r.targetType === "message") return name ? `message “${name}”` : "message";
  return `${type} ${name ?? r.targetId}`;
};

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
  return rows.map((r) => ({
    id: r.id,
    at: r.createdAt.getTime(),
    action: r.action,
    actor: actorLabel(r, names),
    target: targetLabel(r, names),
  }));
}
