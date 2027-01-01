import { answerInvitation } from "../../../teams/answer-invitation";
import { INVITATION_ARGUMENT } from "../../../teams/invitation-argument";
import type { Command } from "../../../types";

/** `agenticid teams invitations decline`. */
export const teamsInvitationsDecline: Command = {
  path: ["teams", "invitations", "decline"],
  summary: "Decline an invitation addressed to you",
  example: "agenticid teams invitations decline inv_abc123",
  positionals: [INVITATION_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => answerInvitation(context, "POST /v1/invitations/{id}/decline"),
};
