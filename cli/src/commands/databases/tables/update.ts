import { request } from "../../../api/request";
import { DATABASE_ARGUMENT, TABLE_ARGUMENT } from "../../../databases/database-arguments";
import { describeTable } from "../../../databases/describe-table";
import { readTablePath } from "../../../databases/read-table-path";
import { requireNumber } from "../../../flags/require-number";
import { requireText } from "../../../flags/require-text";
import { showAnswer } from "../../../output/show-answer";
import type { Command } from "../../../types";

const NO_VERSION =
  "read the table's updated-at with `databases tables get` (shown as `Updated-at`, `updatedAt` in --json) and pass it back, so this change never replaces a newer one";

/** `agenticid databases tables update`. */
export const databasesTablesUpdate: Command = {
  path: ["databases", "tables", "update"],
  summary:
    "Change a table's label (Owner). --updated-at (from `tables get`) refuses overwriting a newer change",
  example:
    'agenticid databases tables update dbs_abc123 orders --label "Customer orders" --updated-at 1765540800000',
  positionals: [DATABASE_ARGUMENT, TABLE_ARGUMENT],
  flags: [
    { name: "label", type: "string", description: "The new label" },
    {
      name: "updated-at",
      type: "number",
      description:
        "Required: the table's updated-at you read with `tables get`; a different current value is refused (409 version_conflict)",
    },
  ],
  auth: true,
  run: async (context) => {
    const label = requireText(context, "label");
    const updatedAt = requireNumber(context, "updated-at", NO_VERSION);
    const answer = await request(context, "PATCH /v1/databases/{id}/tables/{table}", {
      path: readTablePath(context),
      body: { label, updatedAt },
    });
    showAnswer(context, answer, () => describeTable(answer.table));
  },
};
