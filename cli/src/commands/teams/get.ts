import { request } from "../../api/request";
import { showAnswer } from "../../output/show-answer";
import { describeTeam } from "../../teams/describe-team";
import { readTeamId } from "../../teams/read-team-id";
import { TEAM_ARGUMENT } from "../../teams/team-arguments";
import type { Command } from "../../types";

/** `agenticid teams get`. */
export const teamsGet: Command = {
  path: ["teams", "get"],
  summary: "Show one team, with its owner and your role",
  example: "agenticid teams get Research",
  positionals: [TEAM_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: await readTeamId(context) };
    const answer = await request(context, "GET /v1/teams/{id}", { path });
    showAnswer(context, answer, () => describeTeam(answer.team));
  },
};
