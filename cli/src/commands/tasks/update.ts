import { request } from "../../api/request";
import { hasValues } from "../../flags/has-values";
import { readArgument } from "../../flags/read-argument";
import { usageError } from "../../flags/usage-error";
import { showAnswer } from "../../output/show-answer";
import { AGENT } from "../../planning/agent-flag";
import { readOwner } from "../../planning/read-owner";
import { readTask } from "../../tasks/read-task";
import { TASK_ARGUMENT } from "../../tasks/task-arguments";
import { TASK_FLAGS } from "../../tasks/task-flags";
import type { Command } from "../../types";

/** `agenticid tasks update`. */
export const tasksUpdate: Command = {
  path: ["tasks", "update"],
  summary: "Change a task (title, notes, assignee, due date, status, priority)",
  example: "agenticid tasks update tk_abc123 --status in_progress --due none",
  positionals: [TASK_ARGUMENT],
  flags: [AGENT, ...TASK_FLAGS],
  auth: true,
  run: async (context) => {
    const body = readTask(context);
    if (!hasValues(body)) {
      throw usageError("Give at least one thing to change, such as --title or --status");
    }
    const answer = await request(context, "PATCH /v1/tasks/{id}", {
      path: { id: readArgument(context, 0) },
      query: readOwner(context),
      body,
    });
    showAnswer(context, answer, () => `Updated ${answer.task.title} (${answer.task.id})\n`);
  },
};
