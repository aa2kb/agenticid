import { answerInvitation } from "../../../teams/answer-invitation";
import { INVITATION_ARGUMENT } from "../../../teams/invitation-argument";
import type { Command } from "../../../types";

/** `agenticid teams invitations accept`. */
export const teamsInvitationsAccept: Command = {
  path: ["teams", "invitations", "accept"],
  summary: "Accept an invitation addressed to you and join the team",
  example: "agenticid teams invitations accept inv_abc123",
  positionals: [INVITATION_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => answerInvitation(context, "POST /v1/invitations/{id}/accept"),
};
