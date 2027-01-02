import { agents } from "@schema";
import { and, asc, eq, ne } from "void/db";

import { db } from "@/server/database";

import { pickableTeams } from "../databases/pickable-teams";
import type { DriveRow, Who } from "./access";
import { openSharing } from "./open-sharing";

type Candidates = {
  agents: { id: string; name: string; slug: string }[];
  teams: Awaited<ReturnType<typeof pickableTeams>>;
};

const loadOtherAgents = async (drive: DriveRow): Promise<Candidates["agents"]> =>
  db
    .select({ id: agents.id, name: agents.displayName, slug: agents.slug })
    .from(agents)
    .where(
      and(
        eq(agents.workspaceId, drive.workspaceId),
        eq(agents.status, "active"),
        ne(agents.id, drive.ownerAgentId),
      ),
    )
    .orderBy(asc(agents.displayName));

/** Agents and teams the owner can still pick: every active agent except the owner, All Agents and the owner's teams. */
export async function candidates(who: Who, driveId: string): Promise<Candidates> {
  const drive = await openSharing(who, driveId);
  const [others, teams] = await Promise.all([loadOtherAgents(drive), pickableTeams(who)]);
  return { agents: others, teams };
}
