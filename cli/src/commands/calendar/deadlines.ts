import type { TaskDeadline } from "@/lib/api/operations";

import { request } from "../../api/request";
import { readText } from "../../flags/read-text";
import { clipText } from "../../output/clip-text";
import { drawList } from "../../output/draw-list";
import { showAnswer } from "../../output/show-answer";
import { AGENT } from "../../planning/agent-flag";
import { readOwner } from "../../planning/read-owner";
import type { Command } from "../../types";

const TITLE_LENGTH = 50;

function drawDeadline({ date, taskId, title, priority, list }: TaskDeadline): string[] {
  return [date, taskId, clipText(title, TITLE_LENGTH), priority, list.name];
}

/** `agenticid calendar deadlines`. */
export const calendarDeadlines: Command = {
  path: ["calendar", "deadlines"],
  summary:
    "List open tasks assigned to the agent with a due date (the calendar's task-deadline overlay)",
  example: "agenticid calendar deadlines --from 2026-12-01 --to 2026-12-31",
  positionals: [],
  flags: [
    AGENT,
    { name: "from", type: "string", description: "First day, YYYY-MM-DD" },
    { name: "to", type: "string", description: "Last day, YYYY-MM-DD" },
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/calendar/task-deadlines", {
      query: {
        ...readOwner(context),
        from: readText(context, "from"),
        to: readText(context, "to"),
      },
    });
    showAnswer(context, answer, () => {
      const rows = answer.deadlines.map((deadline) => drawDeadline(deadline));
      const header = ["DUE", "TASK ID", "TITLE", "PRIORITY", "LIST"];
      return drawList({ rows, header, empty: "No task deadlines" });
    });
  },
};
