import { agents } from "@schema";
import { asc, eq } from "void/db";

import { db } from "@/server/database";
import { avatarColumn } from "@/server/workspace/sharing";

import { PART_PAGE_SIZE } from "./part-input";

/** The agents whose keys an admin can manage, in pages. */
export async function peoplePart(workspaceId: string, offset: number): Promise<unknown[]> {
  return db
    .select({
      id: agents.id,
      slug: agents.slug,
      name: agents.displayName,
      status: agents.status,
      role: agents.role,
      avatar: avatarColumn,
    })
    .from(agents)
    .where(eq(agents.workspaceId, workspaceId))
    .orderBy(asc(agents.slug))
    .limit(PART_PAGE_SIZE)
    .offset(offset);
}
