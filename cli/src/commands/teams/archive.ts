import { request } from "../../api/request";
import { showAnswer } from "../../output/show-answer";
import { readTeamId } from "../../teams/read-team-id";
import { TEAM_ARGUMENT } from "../../teams/team-arguments";
import type { Command } from "../../types";

/** `agenticid teams archive`. */
export const teamsArchive: Command = {
  path: ["teams", "archive"],
  summary:
    "Archive a team: access through it pauses and pending invitations end (owner or admin; reversible)",
  example: "agenticid teams archive Research",
  positionals: [TEAM_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: await readTeamId(context) };
    const answer = await request(context, "POST /v1/teams/{id}/archive", { path });
    showAnswer(context, answer, () => `Archived ${answer.team.name}\n`);
  },
};
