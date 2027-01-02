import { agents, mailboxes, messages } from "@schema";
import { and, asc, count, eq, sql } from "void/db";

import type { AgentEntry, ManagerRef } from "@/lib/console/types";
import { db } from "@/server/database";
import { avatarColumn } from "@/server/workspace/sharing";

type AgentRow = Omit<AgentEntry, "manager" | "messageCount"> & {
  id: string;
  managerId: string | null;
};

async function selectAgents(workspaceId: string): Promise<AgentRow[]> {
  return db
    .select({
      id: agents.id,
      slug: agents.slug,
      avatar: avatarColumn,
      name: agents.displayName,
      title: agents.title,
      team: agents.team,
      managerId: agents.managerId,
      status: agents.status,
      address: sql<string>`case when ${mailboxes.status} = 'active' then ${mailboxes.address} else '' end`,
    })
    .from(agents)
    .innerJoin(
      mailboxes,
      and(eq(mailboxes.workspaceId, agents.workspaceId), eq(mailboxes.agentId, agents.id)),
    )
    .where(eq(agents.workspaceId, workspaceId))
    .orderBy(asc(agents.displayName), asc(mailboxes.createdAt));
}

async function countMessages(workspaceId: string): Promise<ReadonlyMap<string, number>> {
  const counts = await db
    .select({ agentId: messages.agentId, total: count() })
    .from(messages)
    .where(eq(messages.workspaceId, workspaceId))
    .groupBy(messages.agentId);
  return new Map(counts.map(({ agentId, total }) => [agentId, total]));
}

function managerOf(id: string | null, byId: ReadonlyMap<string, AgentRow>): ManagerRef | null {
  if (id === null || id === "") return null;
  const manager = byId.get(id);
  return manager
    ? { slug: manager.slug, name: manager.name }
    : { slug: null, name: "Unknown manager" };
}

/** The agents of a workspace by name, each once with its first mailbox, its manager and how much mail it has. */
export async function listAgents(workspaceId: string): Promise<AgentEntry[]> {
  const [rows, totals] = await Promise.all([selectAgents(workspaceId), countMessages(workspaceId)]);
  const first = new Map(rows.toReversed().map((row) => [row.id, row]));
  return rows
    .filter((row) => first.get(row.id) === row)
    .map(({ id, managerId, ...agent }) => ({
      ...agent,
      manager: managerOf(managerId, first),
      messageCount: totals.get(id) ?? 0,
    }));
}
