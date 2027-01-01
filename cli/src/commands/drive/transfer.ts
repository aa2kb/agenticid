import { findAgentId } from "../../agents/find-agent-id";
import { request } from "../../api/request";
import { DRIVE_ARGUMENT } from "../../drive/drive-arguments";
import { readDriveId } from "../../drive/read-drive-id";
import { YES_FLAG, confirmAction } from "../../flags/confirm-action";
import { readArgument } from "../../flags/read-argument";
import { clipText } from "../../output/clip-text";
import { showAnswer } from "../../output/show-answer";
import type { Command } from "../../types";

const NAME_LENGTH = 60;

/** `agenticid drive transfer`. */
export const driveTransfer: Command = {
  path: ["drive", "transfer"],
  summary: "Transfer a Shared Drive to another agent (owner); you keep Editor access",
  example: "agenticid drive transfer Research ada --yes",
  positionals: [
    DRIVE_ARGUMENT,
    { name: "agent", description: "The new owner: an id, slug or address", required: true },
  ],
  flags: [YES_FLAG],
  auth: true,
  run: async (context) => {
    confirmAction(context, "Transferring a drive's ownership");
    const answer = await request(context, "POST /v1/drives/{id}/transfer", {
      path: { id: await readDriveId(context) },
      body: { agentId: await findAgentId(context, readArgument(context, 1)) },
    });
    const { name, role } = answer.drive;
    showAnswer(
      context,
      answer,
      () => `Transferred ${clipText(name, NAME_LENGTH)}; your role is now ${role}\n`,
    );
  },
};
