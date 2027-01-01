import { request } from "../../api/request";
import { readFilledText } from "../../flags/read-filled-text";
import { showAnswer } from "../../output/show-answer";
import { readTeamId } from "../../teams/read-team-id";
import { TEAM_ARGUMENT } from "../../teams/team-arguments";
import type { Command } from "../../types";

/** `agenticid teams restore`. */
export const teamsRestore: Command = {
  path: ["teams", "restore"],
  summary: "Restore an archived team and its memberships (owner or admin)",
  example: "agenticid teams restore Research",
  positionals: [TEAM_ARGUMENT],
  flags: [
    {
      name: "owner",
      type: "string",
      description:
        "Manager key only: a new owner (agent id or slug) when the old one is no longer active",
    },
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "POST /v1/teams/{id}/restore", {
      path: { id: await readTeamId(context) },
      body: { ownerId: readFilledText(context, "owner") },
    });
    showAnswer(context, answer, () => {
      const notes = answer.warnings.map(({ message }) => `Note: ${message}\n`);
      return `Restored ${answer.team.name}\n${notes.join("")}`;
    });
  },
};
