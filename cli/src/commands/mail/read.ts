import type { Mail, MailFile } from "@/lib/api/operations";

import { request } from "../../api/request";
import { readArgument } from "../../flags/read-argument";
import { drawFields } from "../../output/draw-fields";
import { showAnswer } from "../../output/show-answer";
import { skipEmpty } from "../../output/skip-empty";
import { writePeople } from "../../output/write-people";
import { writePerson } from "../../output/write-person";
import { writeTime } from "../../output/write-time";
import type { Command } from "../../types";

function describeFiles(files: readonly MailFile[]): string {
  return files
    .map(({ filename, id, sizeBytes }) => `${filename} (${id}, ${sizeBytes} bytes)`)
    .join(", ");
}

function describeMail(mail: Mail): string {
  const fields = drawFields([
    ["From", writePerson(mail.from)],
    ["To", writePeople(mail.to)],
    ["Cc", skipEmpty(writePeople(mail.cc))],
    ["Date", writeTime(mail.at)],
    ["Subject", mail.subject],
    ["Thread", mail.threadId],
    ["Files", skipEmpty(describeFiles(mail.files))],
  ]);
  return `${fields}\n${mail.body}\n`;
}

/** `agenticid mail read`. */
export const mailRead: Command = {
  path: ["mail", "read"],
  summary: "Read one message",
  example: "agenticid mail read msg_abc123",
  positionals: [{ name: "id", description: "Message id", required: true }],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0) };
    const answer = await request(context, "GET /v1/me/messages/{id}", { path });
    showAnswer(context, answer, () => describeMail(answer.message));
  },
};
