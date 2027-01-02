import { auditLog } from "@schema";
import { and, desc, eq, or } from "void/db";
import type { SQL } from "void/db";

import { db } from "@/server/database";

import { agentsById } from "../../teams/agents-by-id";
import type { Caller } from "../../teams/caller";
import type { ActivityEvent } from "./activity-event";
import { actorOf } from "./actor-of";
import { canViewEmail } from "./can-view-email";
import { MAX_EVENTS } from "./max-events";

const TITLES: Readonly<Record<string, string>> = {
  "workspace.address_changed": "Changed workspace address",
  "workspace.branding_changed": "Updated workspace branding",
  "agent.created": "Agent created",
  "agent.updated": "Profile changed",
  "agent.deactivated": "Agent deactivated",
  "agent.reactivated": "Agent reactivated",
  "agent.avatar_changed": "Avatar changed",
};

/** Changes to the agent, and what it changed in the workspace for those who may also read its mail. */
function shownTo(caller: Caller, agent: { id: string }): SQL | undefined {
  const toAgent = and(eq(auditLog.targetType, "agent"), eq(auditLog.targetId, agent.id));
  if (!canViewEmail(caller, agent)) return toAgent;
  const toWorkspace = and(
    eq(auditLog.targetType, "workspace"),
    eq(auditLog.actorType, "agent"),
    eq(auditLog.actorId, agent.id),
  );
  return or(toAgent, toWorkspace);
}

/** Changes to an agent's profile, for anyone in the workspace who can see the agent. */
export async function profileEvents(
  caller: Caller,
  agent: { id: string },
): Promise<ActivityEvent[]> {
  const { workspaceId } = caller;
  const rows = await db
    .select()
    .from(auditLog)
    .where(and(eq(auditLog.workspaceId, workspaceId), shownTo(caller, agent)))
    .orderBy(desc(auditLog.createdAt), desc(auditLog.id))
    .limit(MAX_EVENTS);
  const actorIds = rows.map(({ actorId }) => actorId);
  const people = await agentsById(workspaceId, actorIds);
  // Role changes belong to the access activity.
  const changes = rows.filter(({ action }) => !action.startsWith("agent.role_"));
  return changes.map((row) => ({
    id: `profile:${row.id}`,
    type: "profile",
    action: row.action.replace(/^agent\./, ""),
    title: TITLES[row.action] ?? row.action,
    at: row.createdAt.toISOString(),
    actor: actorOf(people, row),
    source: null,
    detail: {},
  }));
}
