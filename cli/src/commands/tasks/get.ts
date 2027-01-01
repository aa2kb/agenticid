import type { Task } from "@/lib/api/operations";

import { request } from "../../api/request";
import { readArgument } from "../../flags/read-argument";
import { drawCard } from "../../output/draw-card";
import { showAnswer } from "../../output/show-answer";
import { writeAgent } from "../../output/write-agent";
import { AGENT } from "../../planning/agent-flag";
import { readOwner } from "../../planning/read-owner";
import { TASK_ARGUMENT } from "../../tasks/task-arguments";
import type { Command } from "../../types";

const WIDTH = 9;

function describeTask(task: Task): string {
  return drawCard({
    heading: task.title,
    width: WIDTH,
    fields: [
      ["Id", task.id],
      ["List", `${task.list.name} (${task.list.access})`],
      ["Status", task.status],
      ["Priority", task.priority],
      ["Due", task.dueDate ?? "none"],
      ["Assignee", writeAgent(task.assignee, "unassigned")],
    ],
    text: task.notes,
  });
}

/** `agenticid tasks get`. */
export const tasksGet: Command = {
  path: ["tasks", "get"],
  summary: "Show one task",
  example: "agenticid tasks get tk_abc123",
  positionals: [TASK_ARGUMENT],
  flags: [AGENT],
  auth: true,
  run: async (context) => {
    const { task } = await request(context, "GET /v1/tasks/{id}", {
      path: { id: readArgument(context, 0) },
      query: readOwner(context),
    });
    showAnswer(context, { task }, () => describeTask(task));
  },
};
