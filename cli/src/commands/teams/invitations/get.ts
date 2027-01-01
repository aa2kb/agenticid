import type { Invitation } from "@/lib/api/operations";

import { request } from "../../../api/request";
import { readArgument } from "../../../flags/read-argument";
import { drawCard } from "../../../output/draw-card";
import { showAnswer } from "../../../output/show-answer";
import { writeTime } from "../../../output/write-time";
import type { Command } from "../../../types";

function describeInvitation(invitation: Invitation): string {
  return drawCard({
    heading: `${invitation.id}: ${invitation.status}`,
    fields: [
      ["Team", invitation.team.name],
      ["Invitee", invitation.invitee.name],
      ["By", invitation.invitedBy.name],
      ["Role", invitation.role],
      ["Expires", writeTime(invitation.expiresAt)],
    ],
    text: invitation.message,
  });
}

/** `agenticid teams invitations get`. */
export const teamsInvitationsGet: Command = {
  path: ["teams", "invitations", "get"],
  summary: "Show one invitation with basic details of its team",
  example: "agenticid teams invitations get inv_abc123",
  positionals: [{ name: "id", description: "Invitation id", required: true }],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0) };
    const answer = await request(context, "GET /v1/invitations/{id}", { path });
    showAnswer(context, answer, () => describeInvitation(answer.invitation));
  },
};
