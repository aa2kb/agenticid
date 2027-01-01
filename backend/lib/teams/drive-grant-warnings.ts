import { driveGrants } from "@schema";
import { and, count, eq } from "void/db";

import { db } from "@/server/database";

import type { Warning } from "./team-info";

type TeamPlace = { workspaceId: string; teamId: string };

/** Says how many Shared Drive grants a team keeps and what becomes of them; nothing when it has none. */
export async function driveGrantWarnings(
  { workspaceId, teamId }: TeamPlace,
  code: string,
  effect: string,
): Promise<Warning[]> {
  const [grants] = await db
    .select({ total: count() })
    .from(driveGrants)
    .where(
      and(
        eq(driveGrants.workspaceId, workspaceId),
        eq(driveGrants.subjectType, "team"),
        eq(driveGrants.subjectId, teamId),
      ),
    );
  const total = grants?.total ?? 0;
  if (total === 0) return [];
  return [{ code, count: total, message: `${total} Shared Drive grant(s) to this team ${effect}` }];
}
