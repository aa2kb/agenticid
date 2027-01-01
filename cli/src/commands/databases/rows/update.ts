import { request } from "../../../api/request";
import {
  DATABASE_ARGUMENT,
  ROW_ARGUMENT,
  TABLE_ARGUMENT,
} from "../../../databases/database-arguments";
import { describeRow } from "../../../databases/describe-row";
import { DATA_FLAGS, readRowData } from "../../../databases/read-row-data";
import { readRowPath } from "../../../databases/read-row-path";
import { requireNumber } from "../../../flags/require-number";
import { showAnswer } from "../../../output/show-answer";
import type { Command } from "../../../types";

const NO_VERSION =
  "read the row's version with `databases rows get` (shown as `version`) and pass it back, so this update never replaces a newer edit";

/** `agenticid databases rows update`. */
export const databasesRowsUpdate: Command = {
  path: ["databases", "rows", "update"],
  summary:
    "Change a row (Editor); only the values you give change. --version (from `rows get`) refuses overwriting a newer change",
  example:
    "agenticid databases rows update dbs_abc123 orders rec_abc123 --set units__integer=14 --version 1",
  positionals: [DATABASE_ARGUMENT, TABLE_ARGUMENT, ROW_ARGUMENT],
  flags: [
    ...DATA_FLAGS,
    {
      name: "version",
      type: "number",
      description:
        "Required: the version you read with `rows get`; a different current version is refused (409 version_conflict)",
    },
  ],
  auth: true,
  run: async (context) => {
    const version = requireNumber(context, "version", NO_VERSION);
    const answer = await request(context, "PATCH /v1/databases/{id}/tables/{table}/rows/{row}", {
      path: readRowPath(context),
      body: { data: readRowData(context), version },
    });
    showAnswer(context, answer, () => `Updated ${answer.row.id}\n${describeRow(answer.row)}`);
  },
};
