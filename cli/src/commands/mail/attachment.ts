import { requestFile } from "../../api/request-file";
import { writeOperationRequest } from "../../api/write-operation-request";
import { readArgument } from "../../flags/read-argument";
import { saveFile } from "../../output/save-file";
import type { Command } from "../../types";

/** `agenticid mail attachment`. */
export const mailAttachment: Command = {
  path: ["mail", "attachment"],
  summary: "Download one file of a message",
  example: "agenticid mail attachment msg_abc123 att_def456 --out invoice.pdf",
  positionals: [
    { name: "id", description: "Message id", required: true },
    { name: "attachmentId", description: "File id (see `mail read`)", required: true },
  ],
  flags: [
    {
      name: "out",
      type: "string",
      description: "Save to this path (otherwise the bytes go to standard output)",
    },
  ],
  auth: true,
  run: async (context) => {
    const path = { id: readArgument(context, 0), attachmentId: readArgument(context, 1) };
    const name = "GET /v1/me/messages/{id}/attachments/{attachmentId}";
    const bytes = await requestFile(context, writeOperationRequest(name, { path }));
    await saveFile(context, bytes);
  },
};
