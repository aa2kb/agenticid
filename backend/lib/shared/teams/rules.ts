/** What a team may be called, who holds which role, and how long an invitation lasts. Shared by the console, the API and the CLI. */
export const TEAM_NAME_MAX = 60;
export const TEAM_DESCRIPTION_MAX = 280;
export const TEAM_LIMIT = 100; // custom teams per workspace, archived included
export const INVITATION_DAYS = 14;
export const ALL_AGENTS_NAME = "All Agents";

export const TEAM_ROLES = ["owner", "manager", "member"] as const;
export type TeamRole = (typeof TEAM_ROLES)[number];
/** Roles an owner may give with the role command or an invitation: ownership only moves by transfer. */
export const ASSIGNABLE_ROLES = ["manager", "member"] as const;

/** The stable id of a workspace's All Agents team. It derives from the workspace id, never from a name. */
export const allAgentsId = (workspaceId: string): string =>
  `tm_all_${workspaceId.replace(/^ws_/, "")}`;
