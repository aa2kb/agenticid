import type { MailThread } from "@/lib/api/operations";

import { request } from "../../api/request";
import { readPage } from "../../flags/read-page";
import { clipText } from "../../output/clip-text";
import { describeNextPage } from "../../output/describe-next-page";
import { drawTable } from "../../output/draw-table";
import { showAnswer } from "../../output/show-answer";
import { writeTime } from "../../output/write-time";
import type { Command } from "../../types";

const SUBJECT_LENGTH = 60;

function drawThread({ id, lastAt, messageCount, unreadCount, subject }: MailThread): string[] {
  const unread = unreadCount > 0 ? `${unreadCount} new` : "";
  const title = clipText(subject, SUBJECT_LENGTH);
  return [id, writeTime(lastAt), String(messageCount), unread, title];
}

/** `agenticid mail threads`. */
export const mailThreads: Command = {
  path: ["mail", "threads"],
  summary: "List your conversations, latest first",
  example: "agenticid mail threads --limit 5",
  positionals: [],
  flags: [
    { name: "limit", type: "number", description: "How many (1 to 100, default 25)" },
    { name: "cursor", type: "string", description: "The `next` value of the previous page" },
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/me/threads", { query: readPage(context) });
    showAnswer(context, answer, () => {
      if (answer.threads.length === 0) return "No conversations\n";
      const rows = answer.threads.map((thread) => drawThread(thread));
      return (
        drawTable(rows, ["ID", "LAST", "MSGS", "UNREAD", "SUBJECT"]) + describeNextPage(answer)
      );
    });
  },
};
