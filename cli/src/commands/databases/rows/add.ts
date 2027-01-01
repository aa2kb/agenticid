import { request } from "../../../api/request";
import { DATABASE_ARGUMENT, TABLE_ARGUMENT } from "../../../databases/database-arguments";
import { describeRow } from "../../../databases/describe-row";
import { DATA_FLAGS, readRowData } from "../../../databases/read-row-data";
import { readTablePath } from "../../../databases/read-table-path";
import { showAnswer } from "../../../output/show-answer";
import type { Command } from "../../../types";

/** `agenticid databases rows add`. */
export const databasesRowsAdd: Command = {
  path: ["databases", "rows", "add"],
  summary:
    "Add a row (Editor); values are keyed by full field keys, missing ones take their default",
  example:
    "agenticid databases rows add dbs_abc123 orders --set customer__text=Acme --set units__integer=12",
  positionals: [DATABASE_ARGUMENT, TABLE_ARGUMENT],
  flags: DATA_FLAGS,
  auth: true,
  run: async (context) => {
    const answer = await request(context, "POST /v1/databases/{id}/tables/{table}/rows", {
      path: readTablePath(context),
      body: { data: readRowData(context) },
    });
    showAnswer(context, answer, () => `Added ${answer.row.id}\n${describeRow(answer.row)}`);
  },
};
