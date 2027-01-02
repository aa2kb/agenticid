import { agents, mailboxes } from "@schema";
import { and, asc, eq, sql } from "void/db";

import type { AgentRef } from "@/lib/console/types";
import { db } from "@/server/database";
import { avatarColumn } from "@/server/workspace/sharing";

/** The agent a person acts as on the screens that need one: the named one, else the first by name. */
export async function actingAgent(
  workspaceId: string,
  slug: string | undefined,
): Promise<AgentRef | undefined> {
  const [row] = await db
    .select({
      avatar: avatarColumn,
      slug: agents.slug,
      name: agents.displayName,
      address: sql<string>`case when ${mailboxes.status} = 'active' then ${mailboxes.address} else '' end`,
    })
    .from(agents)
    .innerJoin(
      mailboxes,
      and(eq(mailboxes.workspaceId, agents.workspaceId), eq(mailboxes.agentId, agents.id)),
    )
    .where(eq(agents.workspaceId, workspaceId))
    .orderBy(
      sql`case when ${agents.slug} = ${slug ?? ""} then 0 else 1 end`,
      asc(agents.displayName),
      asc(mailboxes.createdAt),
      asc(agents.id),
    )
    .limit(1);
  return row;
}
