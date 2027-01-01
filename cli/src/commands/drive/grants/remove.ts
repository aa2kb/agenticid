import { request } from "../../../api/request";
import { DRIVE_ARGUMENT } from "../../../drive/drive-arguments";
import { readDriveId } from "../../../drive/read-drive-id";
import { readArgument } from "../../../flags/read-argument";
import { showAnswer } from "../../../output/show-answer";
import type { Command } from "../../../types";

/** `agenticid drive grants remove`. */
export const driveGrantsRemove: Command = {
  path: ["drive", "grants", "remove"],
  summary: "Remove one grant (owner); the subject's other grants, such as through a team, stay",
  example: "agenticid drive grants remove Research gr_abc123",
  positionals: [
    DRIVE_ARGUMENT,
    { name: "grant", description: "Grant id (see `drive grants list`)", required: true },
  ],
  flags: [],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "DELETE /v1/drives/{id}/grants/{grantId}", {
      path: { id: await readDriveId(context), grantId: readArgument(context, 1) },
    });
    showAnswer(context, answer, () => "Removed\n");
  },
};
