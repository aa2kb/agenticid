import type { agentTeamInvitations } from "@schema";

export type InvitationRow = typeof agentTeamInvitations.$inferSelect;
export type InvitationStatus = InvitationRow["status"] | "expired";

export type InvitationInfo = {
  id: string;
  team: { id: string; name: string; description: string; status: "active" | "archived" };
  invitee: { id: string; slug: string; name: string };
  invitedBy: { type: "agent" | "member"; id: string; name: string };
  role: "member";
  message: string;
  status: InvitationStatus;
  createdAt: string;
  expiresAt: string;
  respondedAt: string | null;
  can: { accept: boolean; decline: boolean; revoke: boolean };
};
