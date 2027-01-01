import { request } from "../../api/request";
import { readFilledText } from "../../flags/read-filled-text";
import { readText } from "../../flags/read-text";
import { requireText } from "../../flags/require-text";
import { showAnswer } from "../../output/show-answer";
import type { Command } from "../../types";

/** `agenticid teams create`. */
export const teamsCreate: Command = {
  path: ["teams", "create"],
  summary: "Create a team; you become its owner (a manager key names the owner)",
  example: 'agenticid teams create --name Research --description "Market research" --owner ada',
  positionals: [],
  flags: [
    { name: "name", type: "string", description: "Team name (unique in the workspace)" },
    { name: "description", type: "string", description: "What the team is for" },
    {
      name: "owner",
      type: "string",
      description: "Manager key only: the agent (id or slug) that owns the team",
    },
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "POST /v1/teams", {
      body: {
        name: requireText(context, "name"),
        description: readText(context, "description"),
        ownerId: readFilledText(context, "owner"),
      },
    });
    showAnswer(context, answer, () => `Created ${answer.team.name} (${answer.team.id})\n`);
  },
};
