import type { TeamRole } from "@/lib/teams/rules";

/** What the caller is in a team: a role (All Agents counts every agent as a Member), and whether they administer it. */
export type Standing = { role: TeamRole | null; admin: boolean; readAll: boolean };
