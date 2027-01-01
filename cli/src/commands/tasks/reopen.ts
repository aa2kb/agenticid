import { showAnswer } from "../../output/show-answer";
import { AGENT } from "../../planning/agent-flag";
import { changeStatus } from "../../tasks/change-status";
import { TASK_ARGUMENT } from "../../tasks/task-arguments";
import type { Command } from "../../types";

/** `agenticid tasks reopen`. */
export const tasksReopen: Command = {
  path: ["tasks", "reopen"],
  summary: "Reopen a done task (the same as `tasks update --status todo`)",
  example: "agenticid tasks reopen tk_abc123",
  positionals: [TASK_ARGUMENT],
  flags: [AGENT],
  auth: true,
  run: async (context) => {
    const answer = await changeStatus(context, "todo");
    showAnswer(context, answer, () => `Reopened: ${answer.task.title}\n`);
  },
};
