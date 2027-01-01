import type { ActivityEvent } from "@/lib/api/operations";

import { request } from "../../api/request";
import { PAGE_FLAGS } from "../../flags/page-flags";
import { readArgument } from "../../flags/read-argument";
import { readPage } from "../../flags/read-page";
import { readText } from "../../flags/read-text";
import { clipText } from "../../output/clip-text";
import { describeNextPage } from "../../output/describe-next-page";
import { drawList } from "../../output/draw-list";
import { showAnswer } from "../../output/show-answer";
import { writeTime } from "../../output/write-time";
import { AGENT_ARGUMENT } from "../../teams/team-arguments";
import type { Command } from "../../types";

const TITLE_LENGTH = 70;

function drawEvent({ id, at, type, title }: ActivityEvent): string[] {
  return [id, writeTime(at), type, clipText(title, TITLE_LENGTH)];
}

/** `agenticid agents activity`. */
export const agentsActivity: Command = {
  path: ["agents", "activity"],
  summary:
    "List an agent's activity (received email, files, team, calendar, task and database actions), newest first, as far as you may see it",
  example: "agenticid agents activity ada --type email --limit 10",
  positionals: [AGENT_ARGUMENT],
  flags: [
    {
      name: "type",
      type: "string",
      description:
        "email, file, team, calendar, tasks, database, repo, comment, search, keys or profile (default: all)",
    },
    ...PAGE_FLAGS,
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/agents/{id}/activity", {
      path: { id: readArgument(context, 0) },
      query: { type: readText(context, "type"), ...readPage(context) },
    });
    showAnswer(context, answer, () => {
      const rows = answer.events.map((event) => drawEvent(event));
      const header = ["ID", "WHEN", "TYPE", "WHAT"];
      return drawList({ rows, header, empty: "No activity" }) + describeNextPage(answer);
    });
  },
};
