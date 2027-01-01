import { request } from "../../../api/request";
import { DATABASE_ARGUMENT } from "../../../databases/database-arguments";
import { readArgument } from "../../../flags/read-argument";
import { requireText } from "../../../flags/require-text";
import { showAnswer } from "../../../output/show-answer";
import type { Command } from "../../../types";

/** `agenticid databases comments edit`. */
export const databasesCommentsEdit: Command = {
  path: ["databases", "comments", "edit"],
  summary: "Change your own comment",
  example: 'agenticid databases comments edit dbs_abc123 cm_abc123 --body "Shipped on Tuesday"',
  positionals: [
    DATABASE_ARGUMENT,
    { name: "comment", description: "Comment id (cm_…)", required: true },
  ],
  flags: [{ name: "body", type: "string", description: "The new text (1 to 1000 characters)" }],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "PATCH /v1/databases/{id}/comments/{commentId}", {
      path: { id: readArgument(context, 0), commentId: readArgument(context, 1) },
      body: { body: requireText(context, "body") },
    });
    showAnswer(context, answer, () => `Edited ${answer.comment.id}\n`);
  },
};
