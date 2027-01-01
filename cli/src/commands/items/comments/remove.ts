import { request } from "../../../api/request";
import { YES_FLAG, confirmAction } from "../../../flags/confirm-action";
import { readArgument } from "../../../flags/read-argument";
import { readText } from "../../../flags/read-text";
import { REF_FLAG } from "../../../items/item-arguments";
import { showAnswer } from "../../../output/show-answer";
import type { Command } from "../../../types";

/** `agenticid items comments remove`. */
export const itemsCommentsRemove: Command = {
  path: ["items", "comments", "remove"],
  summary: "Remove your comment (replies stay in place)",
  example: "agenticid items comments remove ic_abc123 --yes",
  positionals: [{ name: "comment", description: "The comment id (ic_…)", required: true }],
  flags: [REF_FLAG, YES_FLAG],
  auth: true,
  run: async (context) => {
    confirmAction(context, "Removing a comment");
    const answer = await request(context, "DELETE /v1/items/comments/{commentId}", {
      path: { commentId: readArgument(context, 0) },
      query: { ref: readText(context, "ref") },
    });
    showAnswer(context, answer, () => `Removed ${answer.id}\n`);
  },
};
