import type { agentTeamMembers, agentTeams } from "@schema";

export type TeamRow = typeof agentTeams.$inferSelect;
export type MemberRow = typeof agentTeamMembers.$inferSelect;
