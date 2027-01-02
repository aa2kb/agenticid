import { agents, mailboxes } from "@schema";
import { and, asc, eq } from "void/db";
import type { SQL } from "void/db";

import { db } from "@/server/database";

/** What is read of an agent; the address is missing while it has no active mailbox. */
export type AgentRow = Omit<typeof agents.$inferSelect, "workspaceId"> & { address: string | null };

const columns = {
  id: agents.id,
  slug: agents.slug,
  displayName: agents.displayName,
  title: agents.title,
  team: agents.team,
  managerId: agents.managerId,
  status: agents.status,
  permissions: agents.permissions,
  role: agents.role,
  canCreateTeams: agents.canCreateTeams,
  avatarShape: agents.avatarShape,
  avatarEyes: agents.avatarEyes,
  avatarColor: agents.avatarColor,
  createdAt: agents.createdAt,
  address: mailboxes.address,
};

/** The agents of one workspace that match, by slug, each with its active mail address. */
export async function selectAgents(workspaceId: string, match?: SQL): Promise<AgentRow[]> {
  return db
    .select(columns)
    .from(agents)
    .leftJoin(
      mailboxes,
      and(
        eq(mailboxes.workspaceId, agents.workspaceId),
        eq(mailboxes.agentId, agents.id),
        eq(mailboxes.status, "active"),
      ),
    )
    .where(and(eq(agents.workspaceId, workspaceId), match))
    .orderBy(asc(agents.slug));
}
