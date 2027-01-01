import { request } from "../../../api/request";
import { DATABASE_ARGUMENT } from "../../../databases/database-arguments";
import { readArgument } from "../../../flags/read-argument";
import { showAnswer } from "../../../output/show-answer";
import type { Command } from "../../../types";

/** `agenticid databases comments remove`. */
export const databasesCommentsRemove: Command = {
  path: ["databases", "comments", "remove"],
  summary:
    "Remove a comment: its author, or an Owner. The text disappears; the timeline notes who removed it",
  example: "agenticid databases comments remove dbs_abc123 cm_abc123",
  positionals: [
    DATABASE_ARGUMENT,
    { name: "comment", description: "Comment id (cm_…)", required: true },
  ],
  flags: [],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "DELETE /v1/databases/{id}/comments/{commentId}", {
      path: { id: readArgument(context, 0), commentId: readArgument(context, 1) },
    });
    showAnswer(context, answer, () => `Removed ${answer.id}\n`);
  },
};
