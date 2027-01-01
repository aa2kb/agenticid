import { request } from "../../../api/request";
import { readText } from "../../../flags/read-text";
import { requireText } from "../../../flags/require-text";
import { showAnswer } from "../../../output/show-answer";
import { AGENT } from "../../../planning/agent-flag";
import { readOwner } from "../../../planning/read-owner";
import type { Command } from "../../../types";

/** `agenticid tasks lists create`. */
export const tasksListsCreate: Command = {
  path: ["tasks", "lists", "create"],
  summary: "Create a list: personal, or shared with a team you belong to",
  example: 'agenticid tasks lists create --name "Launch" --team tm_abc123',
  positionals: [],
  flags: [
    AGENT,
    {
      name: "name",
      type: "string",
      description: "List name (unique among your personal lists, or in the team)",
    },
    {
      name: "team",
      type: "string",
      description: "Team id (tm_…) to share the list with; leave out for a personal list",
    },
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "POST /v1/tasks/lists", {
      query: readOwner(context),
      body: { name: requireText(context, "name"), team: readText(context, "team") },
    });
    showAnswer(context, answer, () => `Created ${answer.list.name} (${answer.list.id})\n`);
  },
};
