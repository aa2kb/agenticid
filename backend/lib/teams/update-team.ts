import { agentTeams } from "@schema";
import { and, eq } from "void/db";

import { ALL_AGENTS_NAME } from "@/lib/teams/rules";
import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import type { Caller } from "./caller";
import { cleanDescription } from "./clean-description";
import { cleanTeamName } from "./clean-team-name";
import { getTeam } from "./get-team";
import { isNameTaken } from "./is-name-taken";
import { openCustomTeam } from "./open-custom-team";
import { recordTeam } from "./record-team";
import { requireActive } from "./require-active";
import { requireRole } from "./require-role";
import { teamError } from "./team-error";
import type { TeamInfo } from "./team-info";
import type { TeamRow } from "./team-row";

type TeamPatch = { name?: string | undefined; description?: string | undefined };
type Changes = Partial<Record<keyof TeamPatch, { from: string; to: string }>>;

/** What really changes: a value that is already there is no change. */
function changesTo(team: TeamRow, patch: TeamPatch): Changes {
  const changes: Changes = {};
  if (patch.name !== undefined) {
    const name = cleanTeamName(patch.name);
    if (name.toLowerCase() === ALL_AGENTS_NAME.toLowerCase()) throw teamError.nameTaken();
    if (name !== team.name) changes.name = { from: team.name, to: name };
  }
  if (patch.description !== undefined) {
    const description = cleanDescription(patch.description);
    if (description !== team.description) {
      changes.description = { from: team.description, to: description };
    }
  }
  return changes;
}

async function storeChanges(caller: Caller, team: TeamRow, changes: Changes): Promise<void> {
  const { workspaceId } = caller;
  const { name, description } = changes;
  const nameKey = name?.to.toLowerCase();
  const at = new Date();
  await atomic([
    db
      .update(agentTeams)
      .set({ name: name?.to, nameKey, description: description?.to, updatedAt: at })
      .where(and(eq(agentTeams.workspaceId, workspaceId), eq(agentTeams.id, team.id))),
    ...recordTeam(caller, { teamId: team.id, action: "updated", detail: { changes }, at }),
  ]).catch(async (error: unknown) => {
    if (nameKey !== undefined && (await isNameTaken(workspaceId, nameKey))) {
      throw teamError.nameTaken();
    }
    throw error;
  });
}

/** Changes a team's name or description; sending what is already there changes and records nothing. */
export async function updateTeam(
  caller: Caller,
  teamId: string,
  patch: TeamPatch,
): Promise<TeamInfo> {
  const { team, standing } = await openCustomTeam(caller, teamId);
  requireRole(
    standing,
    ["owner", "manager"],
    "Only the owner, a manager or a workspace admin can edit this team",
  );
  requireActive(team);
  const changes = changesTo(team, patch);
  if (Object.keys(changes).length > 0) await storeChanges(caller, team, changes);
  return getTeam(caller, teamId);
}
