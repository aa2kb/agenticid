import { request } from "../../../api/request";
import { YES_FLAG, confirmAction } from "../../../flags/confirm-action";
import { readArgument } from "../../../flags/read-argument";
import { countNoun } from "../../../output/count-noun";
import { showAnswer } from "../../../output/show-answer";
import { AGENT } from "../../../planning/agent-flag";
import { readOwner } from "../../../planning/read-owner";
import { LIST_ARGUMENT } from "../../../tasks/task-arguments";
import type { Command } from "../../../types";

/** `agenticid tasks lists delete`. */
export const tasksListsDelete: Command = {
  path: ["tasks", "lists", "delete"],
  summary: "Delete a list and every task in it",
  example: "agenticid tasks lists delete tl_abc123 --yes",
  positionals: [LIST_ARGUMENT],
  flags: [AGENT, YES_FLAG],
  auth: true,
  run: async (context) => {
    confirmAction(context, "Deleting a list and its tasks");
    const answer = await request(context, "DELETE /v1/tasks/lists/{id}", {
      path: { id: readArgument(context, 0) },
      query: readOwner(context),
    });
    const removed = countNoun(answer.tasksRemoved, "task");
    showAnswer(context, answer, () => `Deleted the list and ${removed}\n`);
  },
};
