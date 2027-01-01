import { showAnswer } from "../../output/show-answer";
import { AGENT } from "../../planning/agent-flag";
import { changeStatus } from "../../tasks/change-status";
import { TASK_ARGUMENT } from "../../tasks/task-arguments";
import type { Command } from "../../types";

/** `agenticid tasks done`. */
export const tasksDone: Command = {
  path: ["tasks", "done"],
  summary: "Mark a task done (the same as `tasks update --status done`)",
  example: "agenticid tasks done tk_abc123",
  positionals: [TASK_ARGUMENT],
  flags: [AGENT],
  auth: true,
  run: async (context) => {
    const answer = await changeStatus(context, "done");
    showAnswer(context, answer, () => `Done: ${answer.task.title}\n`);
  },
};
