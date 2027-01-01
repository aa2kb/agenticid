import type { ItemComment } from "@/lib/api/operations";

import { request } from "../../../api/request";
import { readPage } from "../../../flags/read-page";
import { COMMENT_PAGE_FLAGS, REF_ARGUMENT } from "../../../items/item-arguments";
import { readReference } from "../../../items/read-reference";
import { clipText } from "../../../output/clip-text";
import { describeNextPage } from "../../../output/describe-next-page";
import { drawList } from "../../../output/draw-list";
import { showAnswer } from "../../../output/show-answer";
import { writeTime } from "../../../output/write-time";
import type { Command } from "../../../types";

const TEXT_LENGTH = 70;
const HEADER = ["ID", "REPLY TO", "WHEN", "BY", "COMMENT"];

function drawComment(comment: ItemComment): string[] {
  const { id, parentId, createdAt, author, body, editedAt, removed } = comment;
  const text = `${clipText(body, TEXT_LENGTH)}${editedAt === null ? "" : " (edited)"}`;
  const replyTo = parentId === null ? "" : `  re ${parentId}`;
  return [id, replyTo, writeTime(createdAt), author.name, removed ? "(removed)" : text];
}

/** `agenticid items comments list`. */
export const itemsCommentsList: Command = {
  path: ["items", "comments", "list"],
  summary: "List the comments and replies on an item, oldest first",
  example: "agenticid items comments list task/tk_abc123 --limit 20",
  positionals: [REF_ARGUMENT],
  flags: COMMENT_PAGE_FLAGS,
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/items/comments", {
      query: { ref: readReference(context), ...readPage(context) },
    });
    showAnswer(context, answer, () => {
      const { title, url } = answer.item;
      const rows = answer.comments.map((comment) => drawComment(comment));
      const list = drawList({ rows, header: HEADER, empty: "No comments" });
      return `${title}  ${url}\n${list}${describeNextPage(answer)}`;
    });
  },
};
