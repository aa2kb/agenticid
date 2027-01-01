import type { TeamRole } from "@/lib/teams/rules";

import type { Caller } from "./caller";
import { memberRow } from "./member-row";
import type { Standing } from "./standing";
import type { TeamRow } from "./team-row";

async function roleIn(caller: Caller, team: TeamRow): Promise<TeamRole | null> {
  if (!caller.agentId) return null;
  if (team.kind === "all_agents") return "member";
  const member = await memberRow(caller.workspaceId, team.id, caller.agentId);
  return member?.role ?? null;
}

/** What the caller is in this team. */
export async function standingIn(caller: Caller, team: TeamRow): Promise<Standing> {
  return { role: await roleIn(caller, team), admin: caller.admin, readAll: caller.readAll };
}
