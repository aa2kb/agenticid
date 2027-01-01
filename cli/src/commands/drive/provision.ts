import { request } from "../../api/request";
import { DRIVE_ARGUMENT } from "../../drive/drive-arguments";
import { readDriveId } from "../../drive/read-drive-id";
import { showAnswer } from "../../output/show-answer";
import type { Command } from "../../types";

/** `agenticid drive provision`. */
export const driveProvision: Command = {
  path: ["drive", "provision"],
  summary: "Retry creating a drive's storage bucket (owner or editor); safe to repeat",
  example: "agenticid drive provision Research",
  positionals: [DRIVE_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const path = { id: await readDriveId(context) };
    const answer = await request(context, "POST /v1/drives/{id}/provision", { path });
    showAnswer(context, answer, () => `${answer.drive.name}: storage ${answer.drive.storage}\n`);
  },
};
