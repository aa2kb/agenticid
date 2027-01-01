import type { Avatar } from "@/lib/agent/avatar";
import type { TeamRole } from "@/lib/teams/rules";

export type MemberInfo = {
  agentId: string;
  slug: string;
  name: string;
  title: string;
  status: "active" | "suspended" | "deactivated";
  role: TeamRole;
  /** True for All Agents: membership follows the agent's status, nobody edits it. */
  automatic: boolean;
  joinedAt: string;
  avatar: Avatar;
};
