import { request } from "../../api/request";
import { YES_FLAG, confirmAction } from "../../flags/confirm-action";
import { readArgument } from "../../flags/read-argument";
import { showAnswer } from "../../output/show-answer";
import type { Command } from "../../types";

/** `agenticid keys revoke`. */
export const keysRevoke: Command = {
  path: ["keys", "revoke"],
  summary: "Revoke a key for good",
  example: "agenticid keys revoke key_abc123 --yes",
  positionals: [{ name: "id", description: "Key id (see `keys list`)", required: true }],
  flags: [YES_FLAG],
  auth: true,
  run: async (context) => {
    confirmAction(context, "Revoking a key");
    const path = { id: readArgument(context, 0) };
    const answer = await request(context, "DELETE /v1/keys/{id}", { path });
    showAnswer(context, answer, () => `Revoked ${answer.apiKey.id}\n`);
  },
};
