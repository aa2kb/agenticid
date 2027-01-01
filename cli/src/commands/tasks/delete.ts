import { request } from "../../api/request";
import { readArgument } from "../../flags/read-argument";
import { showAnswer } from "../../output/show-answer";
import { AGENT } from "../../planning/agent-flag";
import { readOwner } from "../../planning/read-owner";
import { TASK_ARGUMENT } from "../../tasks/task-arguments";
import type { Command } from "../../types";

/** `agenticid tasks delete`. */
export const tasksDelete: Command = {
  path: ["tasks", "delete"],
  summary: "Delete a task",
  example: "agenticid tasks delete tk_abc123",
  positionals: [TASK_ARGUMENT],
  flags: [AGENT],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "DELETE /v1/tasks/{id}", {
      path: { id: readArgument(context, 0) },
      query: readOwner(context),
    });
    showAnswer(context, answer, () => "Deleted\n");
  },
};
