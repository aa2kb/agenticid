import { request } from "../../../api/request";
import { readArgument } from "../../../flags/read-argument";
import { requireText } from "../../../flags/require-text";
import { showAnswer } from "../../../output/show-answer";
import { AGENT } from "../../../planning/agent-flag";
import { readOwner } from "../../../planning/read-owner";
import { LIST_ARGUMENT } from "../../../tasks/task-arguments";
import type { Command } from "../../../types";

/** `agenticid tasks lists update`. */
export const tasksListsUpdate: Command = {
  path: ["tasks", "lists", "update"],
  summary: "Rename a list (its owner; a shared list: its creator, the team's owner or managers)",
  example: 'agenticid tasks lists update tl_abc123 --name "Launch plan"',
  positionals: [LIST_ARGUMENT],
  flags: [AGENT, { name: "name", type: "string", description: "New name" }],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "PATCH /v1/tasks/lists/{id}", {
      path: { id: readArgument(context, 0) },
      query: readOwner(context),
      body: { name: requireText(context, "name") },
    });
    showAnswer(context, answer, () => `Renamed to ${answer.list.name}\n`);
  },
};
