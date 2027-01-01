import { request } from "../../api/request";
import { hasValues } from "../../flags/has-values";
import { readText } from "../../flags/read-text";
import { usageError } from "../../flags/usage-error";
import { showAnswer } from "../../output/show-answer";
import { readTeamId } from "../../teams/read-team-id";
import { TEAM_ARGUMENT } from "../../teams/team-arguments";
import type { Command } from "../../types";

/** `agenticid teams update`. */
export const teamsUpdate: Command = {
  path: ["teams", "update"],
  summary: "Change a team's name or description (owner, manager or admin)",
  example: 'agenticid teams update Research --description "Market and user research"',
  positionals: [TEAM_ARGUMENT],
  flags: [
    { name: "name", type: "string", description: "New name" },
    { name: "description", type: "string", description: "New description" },
  ],
  auth: true,
  run: async (context) => {
    const body = {
      name: readText(context, "name"),
      description: readText(context, "description"),
    };
    if (!hasValues(body)) throw usageError("Give --name or --description");
    const path = { id: await readTeamId(context) };
    const answer = await request(context, "PATCH /v1/teams/{id}", { path, body });
    showAnswer(context, answer, () => `Updated ${answer.team.name}\n`);
  },
};
