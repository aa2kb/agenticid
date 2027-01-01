import { request } from "../../api/request";
import { showAnswer } from "../../output/show-answer";
import { readTeamId } from "../../teams/read-team-id";
import { TEAM_ARGUMENT } from "../../teams/team-arguments";
import type { Command } from "../../types";

/** `agenticid teams leave`. */
export const teamsLeave: Command = {
  path: ["teams", "leave"],
  summary: "Leave a team (the owner must transfer ownership first)",
  example: "agenticid teams leave Research",
  positionals: [TEAM_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "POST /v1/teams/{id}/leave", {
      path: { id: await readTeamId(context) },
    });
    showAnswer(context, answer, () => "You left the team\n");
  },
};
