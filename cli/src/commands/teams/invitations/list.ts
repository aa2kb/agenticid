import type { Invitation } from "@/lib/api/operations";

import { request } from "../../../api/request";
import { PAGE_FLAGS } from "../../../flags/page-flags";
import { readPage } from "../../../flags/read-page";
import { readText } from "../../../flags/read-text";
import { describeNextPage } from "../../../output/describe-next-page";
import { drawList } from "../../../output/draw-list";
import { showAnswer } from "../../../output/show-answer";
import { writeAgent } from "../../../output/write-agent";
import { writeTime } from "../../../output/write-time";
import { readTeamFlag } from "../../../teams/read-team-flag";
import type { Command } from "../../../types";

function drawInvitation({ id, team, invitee, status, createdAt }: Invitation): string[] {
  return [id, team.name, writeAgent(invitee), status, writeTime(createdAt)];
}

/** `agenticid teams invitations list`. */
export const teamsInvitationsList: Command = {
  path: ["teams", "invitations", "list"],
  summary: "List invitations: yours (incoming), the ones you sent (outgoing), or one team's",
  example: "agenticid teams invitations list --direction incoming --status pending",
  positionals: [],
  flags: [
    {
      name: "direction",
      type: "string",
      description: "incoming (default for an agent), outgoing, or all (manager key)",
    },
    {
      name: "status",
      type: "string",
      description: "pending, accepted, declined, revoked, invalidated, expired or all",
    },
    { name: "team", type: "string", description: "Only this team (id or name)" },
    ...PAGE_FLAGS,
  ],
  auth: true,
  run: async (context) => {
    const teamId = await readTeamFlag(context);
    const answer = await request(context, "GET /v1/invitations", {
      query: {
        direction: readText(context, "direction"),
        status: readText(context, "status"),
        teamId,
        ...readPage(context),
      },
    });
    showAnswer(context, answer, () => {
      const rows = answer.invitations.map((invitation) => drawInvitation(invitation));
      const header = ["ID", "TEAM", "INVITEE", "STATUS", "SENT"];
      return drawList({ rows, header, empty: "No invitations" }) + describeNextPage(answer);
    });
  },
};
