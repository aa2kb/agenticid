import { request } from "../../../api/request";
import {
  DATABASE_ARGUMENT,
  ROW_ARGUMENT,
  TABLE_ARGUMENT,
} from "../../../databases/database-arguments";
import { readRowPath } from "../../../databases/read-row-path";
import { showAnswer } from "../../../output/show-answer";
import type { Command } from "../../../types";

/** `agenticid databases rows archive`. */
export const databasesRowsArchive: Command = {
  path: ["databases", "rows", "archive"],
  summary: "Archive a row (Editor); it leaves the default list and keeps its timeline",
  example: "agenticid databases rows archive dbs_abc123 orders rec_abc123",
  positionals: [DATABASE_ARGUMENT, TABLE_ARGUMENT, ROW_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const answer = await request(
      context,
      "POST /v1/databases/{id}/tables/{table}/rows/{row}/archive",
      { path: readRowPath(context) },
    );
    showAnswer(context, answer, () => `Archived ${answer.row.id}\n`);
  },
};
