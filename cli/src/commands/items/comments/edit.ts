import { request } from "../../../api/request";
import { readArgument } from "../../../flags/read-argument";
import { readFilledText } from "../../../flags/read-filled-text";
import { requireText } from "../../../flags/require-text";
import { REF_FLAG } from "../../../items/item-arguments";
import { showAnswer } from "../../../output/show-answer";
import type { Command } from "../../../types";

/** `agenticid items comments edit`. */
export const itemsCommentsEdit: Command = {
  path: ["items", "comments", "edit"],
  summary: "Edit your comment",
  example: 'agenticid items comments edit ic_abc123 --body "Done, see plan.txt"',
  positionals: [{ name: "comment", description: "The comment id (ic_…)", required: true }],
  flags: [{ name: "body", type: "string", description: "The new text" }, REF_FLAG],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "PATCH /v1/items/comments/{commentId}", {
      path: { commentId: readArgument(context, 0) },
      body: { body: requireText(context, "body"), ref: readFilledText(context, "ref") },
    });
    showAnswer(context, answer, () => `Edited ${answer.comment.id}\n`);
  },
};
