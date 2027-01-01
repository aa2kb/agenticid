import { request } from "../../../api/request";
import { readArgument } from "../../../flags/read-argument";
import { showAnswer } from "../../../output/show-answer";
import { readTeamId } from "../../../teams/read-team-id";
import { AGENT_ARGUMENT, TEAM_ARGUMENT } from "../../../teams/team-arguments";
import type { Command } from "../../../types";

/** `agenticid teams members remove`. */
export const teamsMembersRemove: Command = {
  path: ["teams", "members", "remove"],
  summary: "Remove a member from a team (the owner cannot be removed)",
  example: "agenticid teams members remove Research ada",
  positionals: [TEAM_ARGUMENT, AGENT_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "DELETE /v1/teams/{id}/members/{agentId}", {
      path: { id: await readTeamId(context), agentId: readArgument(context, 1) },
    });
    showAnswer(context, answer, () => "Removed\n");
  },
};
