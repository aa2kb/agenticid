import { agentTeams } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import { notFound } from "../api/not-found";
import { abilities } from "./abilities";
import type { Abilities } from "./abilities";
import type { Caller } from "./caller";
import { ensureAllAgents } from "./ensure-all-agents";
import type { Standing } from "./standing";
import { standingIn } from "./standing-in";
import type { TeamRow } from "./team-row";

export type OpenTeam = { team: TeamRow; standing: Standing; can: Abilities };

const sees = ({ admin, readAll, role }: Standing): boolean => admin || readAll || role !== null;

/** The team and the caller's standing in it; 404 for an unknown team and for one the caller may not see. */
export async function openTeam(caller: Caller, teamId: string): Promise<OpenTeam> {
  await ensureAllAgents(caller.workspaceId);
  const [team] = await db
    .select()
    .from(agentTeams)
    .where(and(eq(agentTeams.workspaceId, caller.workspaceId), eq(agentTeams.id, teamId)))
    .limit(1);
  if (!team) throw notFound();
  const standing = await standingIn(caller, team);
  if (!sees(standing)) throw notFound();
  return { team, standing, can: abilities(team, standing) };
}
