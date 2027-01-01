import type { DatabaseComment } from "@/lib/api/operations";

import { request } from "../../../api/request";
import { DATABASE_ARGUMENT } from "../../../databases/database-arguments";
import { readArgument } from "../../../flags/read-argument";
import { drawCard } from "../../../output/draw-card";
import { showAnswer } from "../../../output/show-answer";
import { writeDate } from "../../../output/write-date";
import type { Command } from "../../../types";

function describeComment(comment: DatabaseComment): string {
  const { id, tableKey, rowId, author, body, createdAt, editedAt } = comment;
  const edited = editedAt === null ? "" : `, edited ${writeDate(editedAt)}`;
  return drawCard({
    heading: `${id}  on ${tableKey}/${rowId}`,
    fields: [
      ["By", author],
      ["Written", `${writeDate(createdAt)}${edited}`],
    ],
    text: body,
  });
}

/** `agenticid databases comments get`. */
export const databasesCommentsGet: Command = {
  path: ["databases", "comments", "get"],
  summary: "Show one comment",
  example: "agenticid databases comments get dbs_abc123 cm_abc123",
  positionals: [
    DATABASE_ARGUMENT,
    {
      name: "comment",
      description: "Comment id (cm_…, see `databases timeline`)",
      required: true,
    },
  ],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0), commentId: readArgument(context, 1) };
    const answer = await request(context, "GET /v1/databases/{id}/comments/{commentId}", { path });
    showAnswer(context, answer, () => describeComment(answer.comment));
  },
};
