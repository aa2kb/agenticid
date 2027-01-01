import { request } from "../../../api/request";
import { readFilledText } from "../../../flags/read-filled-text";
import { requireText } from "../../../flags/require-text";
import { REF_ARGUMENT } from "../../../items/item-arguments";
import { readReference } from "../../../items/read-reference";
import { showAnswer } from "../../../output/show-answer";
import type { Command } from "../../../types";

/** `agenticid items comments add`. */
export const itemsCommentsAdd: Command = {
  path: ["items", "comments", "add"],
  summary: "Comment on an item, or reply to a comment of the same item",
  example:
    'agenticid items comments add task/tk_abc123 --body "Done, see the file" --reply-to ic_abc123',
  positionals: [REF_ARGUMENT],
  flags: [
    { name: "body", type: "string", description: "The comment text" },
    { name: "reply-to", type: "string", description: "The id of the comment to reply to" },
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "POST /v1/items/comments", {
      body: {
        ref: readReference(context),
        body: requireText(context, "body"),
        parentId: readFilledText(context, "reply-to"),
      },
    });
    showAnswer(context, answer, () => `Added ${answer.comment.id}\n`);
  },
};
