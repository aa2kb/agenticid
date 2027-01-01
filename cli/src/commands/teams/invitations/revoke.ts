import { answerInvitation } from "../../../teams/answer-invitation";
import { INVITATION_ARGUMENT } from "../../../teams/invitation-argument";
import type { Command } from "../../../types";

/** `agenticid teams invitations revoke`. */
export const teamsInvitationsRevoke: Command = {
  path: ["teams", "invitations", "revoke"],
  summary: "Withdraw an invitation you sent (owner, manager or admin)",
  example: "agenticid teams invitations revoke inv_abc123",
  positionals: [INVITATION_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => answerInvitation(context, "POST /v1/invitations/{id}/revoke"),
};
