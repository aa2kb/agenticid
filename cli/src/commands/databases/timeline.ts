import type { DatabaseTimeline } from "@/lib/api/operations";

import { request } from "../../api/request";
import {
  DATABASE_ARGUMENT,
  ROW_ARGUMENT,
  TABLE_ARGUMENT,
} from "../../databases/database-arguments";
import { DATABASE_PAGE_FLAGS } from "../../databases/database-page-flags";
import { readRowPath } from "../../databases/read-row-path";
import { readPage } from "../../flags/read-page";
import { readText } from "../../flags/read-text";
import { clipText } from "../../output/clip-text";
import { describeNextPage } from "../../output/describe-next-page";
import { drawList } from "../../output/draw-list";
import { showAnswer } from "../../output/show-answer";
import { writeDate } from "../../output/write-date";
import type { Command } from "../../types";

const COMMENT_LENGTH = 70;
const CHANGES_LENGTH = 60;

type Entry = DatabaseTimeline["entries"][number];

function drawEntry(entry: Entry): string[] {
  const when = writeDate(entry.createdAt);
  if (entry.kind === "comment") {
    const edited = entry.editedAt === null ? "" : " (edited)";
    const text = `${clipText(entry.body, COMMENT_LENGTH)}${edited}`;
    return [entry.id, when, "comment", entry.author, text];
  }
  const changes = clipText(JSON.stringify(entry.changes), CHANGES_LENGTH);
  const what = entry.changes.length > 0 ? `${entry.action} ${changes}` : entry.action;
  return [entry.id, when, "activity", entry.actor, what];
}

/** `agenticid databases timeline`. */
export const databasesTimeline: Command = {
  path: ["databases", "timeline"],
  summary: "Show a row's timeline: its comments and its changes, oldest first, with the counts",
  example: "agenticid databases timeline dbs_abc123 orders rec_abc123 --filter comments",
  positionals: [DATABASE_ARGUMENT, TABLE_ARGUMENT, ROW_ARGUMENT],
  flags: [
    { name: "filter", type: "string", description: "all, comments or activity (default: all)" },
    ...DATABASE_PAGE_FLAGS,
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(
      context,
      "GET /v1/databases/{id}/tables/{table}/rows/{row}/timeline",
      {
        path: readRowPath(context),
        query: { filter: readText(context, "filter"), ...readPage(context) },
      },
    );
    showAnswer(context, answer, () => {
      const { all, comments, activity } = answer.counts;
      const rows = answer.entries.map((entry) => drawEntry(entry));
      const header = ["ID", "WHEN", "KIND", "BY", "WHAT"];
      const list = drawList({ rows, header, empty: "Nothing yet" });
      const counts = `All ${all}, comments ${comments}, activity ${activity}`;
      return `${counts}\n${list}${describeNextPage(answer)}`;
    });
  },
};
