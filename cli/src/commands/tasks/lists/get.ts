import { request } from "../../../api/request";
import { readArgument } from "../../../flags/read-argument";
import { showAnswer } from "../../../output/show-answer";
import { AGENT } from "../../../planning/agent-flag";
import { readOwner } from "../../../planning/read-owner";
import { drawTaskLists } from "../../../tasks/draw-task-lists";
import { LIST_ARGUMENT } from "../../../tasks/task-arguments";
import type { Command } from "../../../types";

/** `agenticid tasks lists get`. */
export const tasksListsGet: Command = {
  path: ["tasks", "lists", "get"],
  summary: "Show one list you may open",
  example: "agenticid tasks lists get tl_abc123",
  positionals: [LIST_ARGUMENT],
  flags: [AGENT],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/tasks/lists/{id}", {
      path: { id: readArgument(context, 0) },
      query: readOwner(context),
    });
    showAnswer(context, answer, () => drawTaskLists([answer.list]));
  },
};
