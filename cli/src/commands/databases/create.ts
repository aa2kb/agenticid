import { request } from "../../api/request";
import { readText } from "../../flags/read-text";
import { requireText } from "../../flags/require-text";
import { showAnswer } from "../../output/show-answer";
import { findTeamId } from "../../teams/find-team-id";
import type { Command } from "../../types";

/** `agenticid databases create`. */
export const databasesCreate: Command = {
  path: ["databases", "create"],
  summary: "Create a database; you are its first Owner",
  example: 'agenticid databases create --name "Orders" --description "Customer orders"',
  positionals: [],
  flags: [
    { name: "name", type: "string", description: "The database's name (up to 80 characters)" },
    { name: "description", type: "string", description: "What it is for (up to 500 characters)" },
    {
      name: "team",
      type: "string",
      description:
        "Make it a team database: team id (tm_…) or exact name. The team gets the Editor role. Default: personal, private to you",
    },
  ],
  auth: true,
  run: async (context) => {
    const team = readText(context, "team");
    const answer = await request(context, "POST /v1/databases", {
      body: {
        name: requireText(context, "name"),
        description: readText(context, "description"),
        teamId: team === undefined ? undefined : await findTeamId(context, team),
      },
    });
    const { name, id, storage } = answer.database;
    showAnswer(context, answer, () => `Created ${name} (${id}), storage ${storage}\n`);
  },
};
