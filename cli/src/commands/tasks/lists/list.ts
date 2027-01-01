import { request } from "../../../api/request";
import { showAnswer } from "../../../output/show-answer";
import { AGENT } from "../../../planning/agent-flag";
import { readOwner } from "../../../planning/read-owner";
import { drawTaskLists } from "../../../tasks/draw-task-lists";
import type { Command } from "../../../types";

/** `agenticid tasks lists list`. */
export const tasksListsList: Command = {
  path: ["tasks", "lists", "list"],
  summary: "List the task lists you may open, with open counts",
  example: "agenticid tasks lists list",
  positionals: [],
  flags: [AGENT],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/tasks/lists", { query: readOwner(context) });
    showAnswer(context, answer, () => drawTaskLists(answer.lists));
  },
};
