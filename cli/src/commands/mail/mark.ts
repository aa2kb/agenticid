import { request } from "../../api/request";
import { isOn } from "../../flags/is-on";
import { readArgument } from "../../flags/read-argument";
import { usageError } from "../../flags/usage-error";
import { showAnswer } from "../../output/show-answer";
import type { Command } from "../../types";

/** `agenticid mail mark`. */
export const mailMark: Command = {
  path: ["mail", "mark"],
  summary: "Mark a received message read or unread",
  example: "agenticid mail mark msg_abc123 --unread",
  positionals: [{ name: "id", description: "Message id", required: true }],
  flags: [
    { name: "read", type: "boolean", description: "Mark it read (the default)" },
    { name: "unread", type: "boolean", description: "Mark it unread" },
  ],
  auth: true,
  run: async (context) => {
    if (isOn(context, "read") && isOn(context, "unread")) {
      throw usageError("Use --read or --unread, not both");
    }
    const answer = await request(context, "PATCH /v1/me/messages/{id}", {
      path: { id: readArgument(context, 0) },
      body: { read: !isOn(context, "unread") },
    });
    const { id, read } = answer.message;
    showAnswer(context, answer, () => `${id} is ${read ? "read" : "unread"}\n`);
  },
};
