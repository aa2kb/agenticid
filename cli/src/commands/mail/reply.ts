import { request } from "../../api/request";
import { isOn } from "../../flags/is-on";
import { readArgument } from "../../flags/read-argument";
import { BODY_FLAGS } from "../../mail/body-flags";
import { describeSent } from "../../mail/describe-sent";
import { readMessageBody } from "../../mail/read-message-body";
import { showAnswer } from "../../output/show-answer";
import type { Command } from "../../types";

/** `agenticid mail reply`. */
export const mailReply: Command = {
  path: ["mail", "reply"],
  summary: "Answer a message in its thread",
  example: 'agenticid mail reply msg_abc123 --text "Thanks, done." --all',
  positionals: [{ name: "id", description: "Id of the message to answer", required: true }],
  flags: [
    { name: "all", type: "boolean", description: "Also answer everyone else on the message" },
    ...BODY_FLAGS,
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "POST /v1/me/messages/{id}/reply", {
      path: { id: readArgument(context, 0) },
      body: { replyAll: isOn(context, "all"), ...(await readMessageBody(context)) },
    });
    showAnswer(context, answer, () => describeSent(answer));
  },
};
