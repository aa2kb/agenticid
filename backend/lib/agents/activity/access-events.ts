import { apiKeys, auditLog } from "@schema";
import { and, desc, eq, inArray, or } from "void/db";
import type { SQL } from "void/db";

import { db } from "@/server/database";

import { agentsById } from "../../teams/agents-by-id";
import type { AgentLite } from "../../teams/agents-by-id";
import type { Caller } from "../../teams/caller";
import type { ActivityEvent } from "./activity-event";
import { actorOf } from "./actor-of";
import { MAX_EVENTS } from "./max-events";

const TITLES: Readonly<Record<string, string>> = {
  "api_key.issued": "Created access key",
  "api_key.revoked": "Revoked access key",
  "api_key.rotated": "Rotated access key",
  "agent.role_agent": "Changed role to Agent",
  "agent.role_admin": "Changed role to Admin",
};

/** An audit row with the name and the agent of its key, when it is about a key. */
type AccessRow = {
  audit: typeof auditLog.$inferSelect;
  label: string | null;
  owner: string | null;
};

const ofKey = and(
  eq(auditLog.workspaceId, apiKeys.workspaceId),
  eq(auditLog.targetType, "api_key"),
  eq(auditLog.targetId, apiKeys.id),
);

/** About a key of the agent, about the agent, or done by it. */
const involving = (agentId: string): SQL | undefined =>
  or(
    eq(apiKeys.agentId, agentId),
    and(eq(auditLog.targetType, "agent"), eq(auditLog.targetId, agentId)),
    and(eq(auditLog.actorType, "agent"), eq(auditLog.actorId, agentId)),
  );

async function latestChanges(workspaceId: string, agentId: string): Promise<AccessRow[]> {
  const isAccess = inArray(auditLog.action, Object.keys(TITLES));
  return db
    .select({ audit: auditLog, label: apiKeys.name, owner: apiKeys.agentId })
    .from(auditLog)
    .leftJoin(apiKeys, ofKey)
    .where(and(eq(auditLog.workspaceId, workspaceId), isAccess, involving(agentId)))
    .orderBy(desc(auditLog.createdAt), desc(auditLog.id))
    .limit(MAX_EVENTS);
}

const accessEvent = (
  { audit, label, owner }: AccessRow,
  people: ReadonlyMap<string, AgentLite>,
): ActivityEvent => ({
  id: `keys:${audit.id}`,
  type: "keys",
  action: audit.action,
  at: audit.createdAt.toISOString(),
  title: [TITLES[audit.action], label].filter(Boolean).join(" · "),
  actor: actorOf(people, audit),
  source: null,
  detail: { agentId: owner ?? audit.targetId, target: audit.targetId },
});

/** Keys issued, rotated and revoked and role changes, for the agent itself and callers with the Admin role. */
export async function accessEvents(
  caller: Caller,
  agent: { id: string },
): Promise<ActivityEvent[]> {
  if (!caller.keyAdmin && caller.agentId !== agent.id) return [];
  const rows = await latestChanges(caller.workspaceId, agent.id);
  const actorIds = rows.map(({ audit }) => audit.actorId);
  const people = await agentsById(caller.workspaceId, actorIds);
  return rows.map((row) => accessEvent(row, people));
}
