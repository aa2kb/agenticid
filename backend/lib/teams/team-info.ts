import type { Avatar } from "@/lib/agent/avatar";
import type { TeamRole } from "@/lib/teams/rules";

import type { Abilities } from "./abilities";

export type TeamInfo = {
  id: string;
  name: string;
  description: string;
  kind: "custom" | "all_agents";
  default: boolean;
  automatic: boolean;
  status: "active" | "archived";
  memberCount: number;
  owner: { avatar: Avatar; id: string; slug: string; name: string } | null;
  /** The caller's role in this team; null for an admin or reader who is not a member. */
  role: TeamRole | null;
  can: Abilities;
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
};

export type Warning = { code: string; message: string; count: number };
export type TeamWithWarnings = { team: TeamInfo; warnings: Warning[] };
