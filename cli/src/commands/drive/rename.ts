import { request } from "../../api/request";
import { DRIVE_ARGUMENT } from "../../drive/drive-arguments";
import { readDriveId } from "../../drive/read-drive-id";
import { requireText } from "../../flags/require-text";
import { showAnswer } from "../../output/show-answer";
import type { Command } from "../../types";

/** `agenticid drive rename`. */
export const driveRename: Command = {
  path: ["drive", "rename"],
  summary: "Rename a Shared Drive (owner)",
  example: 'agenticid drive rename Research --name "Market research"',
  positionals: [DRIVE_ARGUMENT],
  flags: [{ name: "name", type: "string", description: "The new name" }],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "PATCH /v1/drives/{id}", {
      path: { id: await readDriveId(context) },
      body: { name: requireText(context, "name") },
    });
    showAnswer(context, answer, () => `Renamed to ${answer.drive.name}\n`);
  },
};
