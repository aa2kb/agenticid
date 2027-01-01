import type { Mail } from "@/lib/api/operations";

import { request } from "../../api/request";
import { readArgument } from "../../flags/read-argument";
import { showAnswer } from "../../output/show-answer";
import { writePeople } from "../../output/write-people";
import { writePerson } from "../../output/write-person";
import { writeTime } from "../../output/write-time";
import type { Command } from "../../types";

function describeMessage({ direction, at, id, from, to, body }: Mail): string {
  const side = direction === "out" ? "sent" : "received";
  return `--- ${side} ${writeTime(at)}  ${id}\nFrom ${writePerson(from)}\nTo   ${writePeople(to)}\n\n${body}\n`;
}

/** `agenticid mail thread`. */
export const mailThread: Command = {
  path: ["mail", "thread"],
  summary: "Read a whole conversation, oldest message first",
  example: "agenticid mail thread msg_abc123",
  positionals: [{ name: "id", description: "Thread id", required: true }],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0) };
    const answer = await request(context, "GET /v1/me/threads/{id}", { path });
    const { messages } = answer.thread;
    showAnswer(context, answer, () =>
      messages.map((message) => describeMessage(message)).join("\n"),
    );
  },
};
