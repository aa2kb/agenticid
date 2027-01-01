import type { Task } from "@/lib/api/operations";

import { request } from "../../api/request";
import { readPage } from "../../flags/read-page";
import { readText } from "../../flags/read-text";
import { clipText } from "../../output/clip-text";
import { describeNextPage } from "../../output/describe-next-page";
import { drawList } from "../../output/draw-list";
import { showAnswer } from "../../output/show-answer";
import { AGENT } from "../../planning/agent-flag";
import { LONG_PAGE_FLAGS } from "../../planning/long-page-flags";
import { readOwner } from "../../planning/read-owner";
import type { Command } from "../../types";

const TITLE_LENGTH = 50;
const HEADER = ["ID", "", "TASK", "DUE", "PRIORITY", "STATUS", "ASSIGNEE", "LIST"];

function drawTask({ id, done, title, dueDate, priority, status, assignee, list }: Task): string[] {
  const box = done ? "[x]" : "[ ]";
  const name = clipText(title, TITLE_LENGTH);
  const who = assignee?.slug ?? "unassigned";
  return [id, box, name, dueDate ?? "", priority, status, who, list.name];
}

/** `agenticid tasks list`. */
export const tasksList: Command = {
  path: ["tasks", "list"],
  summary: "List tasks of the lists you may open, with search and filters",
  example: "agenticid tasks list --list tl_abc123 --state open --q invoice --assignee none",
  positionals: [],
  flags: [
    AGENT,
    { name: "list", type: "string", description: "Only this list (tl_…)" },
    { name: "state", type: "string", description: "open, done or all (default all)" },
    { name: "status", type: "string", description: "todo, in_progress or done" },
    { name: "q", type: "string", description: "Title or notes contain this text" },
    {
      name: "assignee",
      type: "string",
      description: "Agent id or slug, or `none` for Unassigned",
    },
    { name: "priority", type: "string", description: "low, normal, high or urgent" },
    { name: "due-from", type: "string", description: "Due on or after this day (YYYY-MM-DD)" },
    { name: "due-to", type: "string", description: "Due on or before this day (YYYY-MM-DD)" },
    ...LONG_PAGE_FLAGS,
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/tasks", {
      query: {
        ...readOwner(context),
        list: readText(context, "list"),
        state: readText(context, "state"),
        status: readText(context, "status"),
        q: readText(context, "q"),
        assignee: readText(context, "assignee"),
        priority: readText(context, "priority"),
        dueFrom: readText(context, "due-from"),
        dueTo: readText(context, "due-to"),
        ...readPage(context),
      },
    });
    showAnswer(context, answer, () => {
      const rows = answer.tasks.map((task) => drawTask(task));
      return drawList({ rows, header: HEADER, empty: "No tasks" }) + describeNextPage(answer);
    });
  },
};
