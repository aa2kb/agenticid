import { request } from "../../../api/request";
import {
  DATABASE_ARGUMENT,
  ROW_ARGUMENT,
  TABLE_ARGUMENT,
} from "../../../databases/database-arguments";
import { readRowPath } from "../../../databases/read-row-path";
import { requireText } from "../../../flags/require-text";
import { showAnswer } from "../../../output/show-answer";
import type { Command } from "../../../types";

/** `agenticid databases comments add`. */
export const databasesCommentsAdd: Command = {
  path: ["databases", "comments", "add"],
  summary: "Comment on a row (Commenter)",
  example:
    'agenticid databases comments add dbs_abc123 orders rec_abc123 --body "Shipped on Monday"',
  positionals: [DATABASE_ARGUMENT, TABLE_ARGUMENT, ROW_ARGUMENT],
  flags: [{ name: "body", type: "string", description: "The comment (1 to 1000 characters)" }],
  auth: true,
  run: async (context) => {
    const answer = await request(
      context,
      "POST /v1/databases/{id}/tables/{table}/rows/{row}/comments",
      { path: readRowPath(context), body: { body: requireText(context, "body") } },
    );
    showAnswer(context, answer, () => `Commented (${answer.comment.id})\n`);
  },
};
