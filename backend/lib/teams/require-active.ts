import { teamError } from "./team-error";
import type { TeamRow } from "./team-row";

/** Refuses to change an archived team. */
export function requireActive(team: TeamRow): void {
  if (team.status === "archived") throw teamError.archived();
}
