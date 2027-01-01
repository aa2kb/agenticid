import type { MailSummary } from "@/lib/api/operations";

import { request } from "../../api/request";
import { isOn } from "../../flags/is-on";
import { readFilledText } from "../../flags/read-filled-text";
import { readPage } from "../../flags/read-page";
import { readText } from "../../flags/read-text";
import { usageError } from "../../flags/usage-error";
import { clipText } from "../../output/clip-text";
import { describeNextPage } from "../../output/describe-next-page";
import { drawTable } from "../../output/draw-table";
import { showAnswer } from "../../output/show-answer";
import { writePerson } from "../../output/write-person";
import { writeTime } from "../../output/write-time";
import type { Command, Context } from "../../types";

const NAME_LENGTH = 32;
const SUBJECT_LENGTH = 60;

function readDirection(context: Context): string | undefined {
  const direction = readFilledText(context, "direction");
  if (direction === undefined || direction === "in" || direction === "out") return direction;
  throw usageError("--direction is in or out");
}

function drawMessage({ id, at, direction, read, from, to, subject }: MailSummary): string[] {
  const isSent = direction === "out";
  const received = read ? "read" : "NEW";
  return [
    id,
    writeTime(at),
    isSent ? "sent" : received,
    clipText(writePerson(isSent ? to[0] : from), NAME_LENGTH),
    clipText(subject, SUBJECT_LENGTH),
  ];
}

/** `agenticid mail list`. */
export const mailList: Command = {
  path: ["mail", "list"],
  summary: "List your mail, newest first",
  example: "agenticid mail list --unread --limit 10",
  positionals: [],
  flags: [
    { name: "direction", type: "string", description: "in (received) or out (sent)" },
    { name: "unread", type: "boolean", description: "Only received mail you have not read" },
    { name: "thread", type: "string", description: "Only messages of this thread id" },
    { name: "q", type: "string", description: "Subject or sender contains this text" },
    { name: "limit", type: "number", description: "How many (1 to 100, default 25)" },
    { name: "cursor", type: "string", description: "The `next` value of the previous page" },
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/me/messages", {
      query: {
        direction: readDirection(context),
        unread: isOn(context, "unread") ? "true" : undefined,
        thread: readText(context, "thread"),
        q: readText(context, "q"),
        ...readPage(context),
      },
    });
    showAnswer(context, answer, () => {
      if (answer.messages.length === 0) return "No messages\n";
      const rows = answer.messages.map((message) => drawMessage(message));
      return drawTable(rows, ["ID", "WHEN", "", "WITH", "SUBJECT"]) + describeNextPage(answer);
    });
  },
};
