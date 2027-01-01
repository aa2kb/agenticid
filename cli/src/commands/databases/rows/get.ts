import { request } from "../../../api/request";
import {
  DATABASE_ARGUMENT,
  ROW_ARGUMENT,
  TABLE_ARGUMENT,
} from "../../../databases/database-arguments";
import { describeRow } from "../../../databases/describe-row";
import { readRowPath } from "../../../databases/read-row-path";
import { showAnswer } from "../../../output/show-answer";
import type { Command } from "../../../types";

/** `agenticid databases rows get`. */
export const databasesRowsGet: Command = {
  path: ["databases", "rows", "get"],
  summary: "Show one row with its version",
  example: "agenticid databases rows get dbs_abc123 orders rec_abc123",
  positionals: [DATABASE_ARGUMENT, TABLE_ARGUMENT, ROW_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = readRowPath(context);
    const answer = await request(context, "GET /v1/databases/{id}/tables/{table}/rows/{row}", {
      path,
    });
    showAnswer(context, answer, () => describeRow(answer.row));
  },
};
