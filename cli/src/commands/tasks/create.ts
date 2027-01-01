import { request } from "../../api/request";
import { requireText } from "../../flags/require-text";
import { showAnswer } from "../../output/show-answer";
import { AGENT } from "../../planning/agent-flag";
import { readOwner } from "../../planning/read-owner";
import { readTask } from "../../tasks/read-task";
import { TASK_FLAGS } from "../../tasks/task-flags";
import type { Command } from "../../types";

/** `agenticid tasks create`. */
export const tasksCreate: Command = {
  path: ["tasks", "create"],
  summary: "Add a task to a list",
  example:
    'agenticid tasks create --list tl_abc123 --title "Send invoice" --assignee ada --due 2026-12-20 --priority high',
  positionals: [],
  flags: [AGENT, { name: "list", type: "string", description: "The list (tl_…)" }, ...TASK_FLAGS],
  auth: true,
  run: async (context) => {
    const needed = { title: requireText(context, "title"), list: requireText(context, "list") };
    const answer = await request(context, "POST /v1/tasks", {
      query: readOwner(context),
      body: { ...readTask(context), ...needed },
    });
    showAnswer(context, answer, () => `Created ${answer.task.title} (${answer.task.id})\n`);
  },
};
