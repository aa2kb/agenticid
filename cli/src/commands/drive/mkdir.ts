import { request } from "../../api/request";
import { DRIVE_ARGUMENT } from "../../drive/drive-arguments";
import { readDriveId } from "../../drive/read-drive-id";
import { readNode } from "../../drive/read-node";
import { readFilledText } from "../../flags/read-filled-text";
import { requireText } from "../../flags/require-text";
import { showAnswer } from "../../output/show-answer";
import type { Command } from "../../types";

/** `agenticid drive mkdir`. */
export const driveMkdir: Command = {
  path: ["drive", "mkdir"],
  summary: "Create a folder (owner or editor)",
  example: 'agenticid drive mkdir Research --name "Reports" --parent nd_abc123',
  positionals: [DRIVE_ARGUMENT],
  flags: [
    { name: "name", type: "string", description: "The folder's name" },
    { name: "parent", type: "string", description: "A folder id; leave it out for the root" },
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "POST /v1/drives/{id}/folders", {
      path: { id: await readDriveId(context) },
      body: {
        name: requireText(context, "name"),
        parentId: readFilledText(context, "parent"),
      },
    });
    showAnswer(context, answer, () => {
      const { name, id } = readNode(answer.node);
      return `Created folder ${name} (${id})\n`;
    });
  },
};
