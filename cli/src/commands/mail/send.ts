import { request } from "../../api/request";
import { readList } from "../../flags/read-list";
import { requireText } from "../../flags/require-text";
import { usageError } from "../../flags/usage-error";
import { BODY_FLAGS } from "../../mail/body-flags";
import { describeSent } from "../../mail/describe-sent";
import { readMessageBody } from "../../mail/read-message-body";
import { showAnswer } from "../../output/show-answer";
import type { Command } from "../../types";

/** `agenticid mail send`. */
export const mailSend: Command = {
  path: ["mail", "send"],
  summary: "Send a new email from your own address",
  example:
    'agenticid mail send --to ada@example.com --subject "Invoice" --text "Attached." --attach invoice.pdf',
  positionals: [],
  flags: [
    {
      name: "to",
      type: "list",
      description: "Recipient (repeat the flag or separate with commas)",
    },
    { name: "cc", type: "list", description: "Cc recipient" },
    { name: "bcc", type: "list", description: "Bcc recipient" },
    { name: "subject", type: "string", description: "Subject (one line)" },
    ...BODY_FLAGS,
  ],
  auth: true,
  run: async (context) => {
    const to = readList(context, "to");
    if (to.length === 0) throw usageError("--to is required");
    const subject = requireText(context, "subject");
    const answer = await request(context, "POST /v1/me/messages", {
      body: {
        to,
        cc: readList(context, "cc"),
        bcc: readList(context, "bcc"),
        subject,
        ...(await readMessageBody(context)),
      },
    });
    showAnswer(context, answer, () => describeSent(answer));
  },
};
