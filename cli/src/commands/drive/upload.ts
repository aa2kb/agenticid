import { request } from "../../api/request";
import { DRIVE_ARGUMENT } from "../../drive/drive-arguments";
import { readDriveId } from "../../drive/read-drive-id";
import { readNode } from "../../drive/read-node";
import { readArgument } from "../../flags/read-argument";
import { readText } from "../../flags/read-text";
import { showAnswer } from "../../output/show-answer";
import { writeSize } from "../../output/write-size";
import { readUserFile } from "../../read-user-file";
import type { Command } from "../../types";

/** `agenticid drive upload`. */
export const driveUpload: Command = {
  path: ["drive", "upload"],
  summary: "Upload a file from this computer (owner or editor; up to the API's size limit)",
  example: "agenticid drive upload Research ./report.pdf --parent nd_abc123 --name Q4.pdf",
  positionals: [
    DRIVE_ARGUMENT,
    { name: "path", description: "The file to upload", required: true },
  ],
  flags: [
    {
      name: "name",
      type: "string",
      description: "The name in the drive (default: the file's own name)",
    },
    { name: "parent", type: "string", description: "A folder id; leave it out for the root" },
  ],
  auth: true,
  run: async (context) => {
    const file = readArgument(context, 1);
    const bytes = await readUserFile(context.io, file);
    const name = readText(context, "name") ?? file.split("/").at(-1) ?? file;
    const answer = await request(context, "POST /v1/drives/{id}/files", {
      path: { id: await readDriveId(context) },
      query: { name, parent: readText(context, "parent") },
      bytes,
    });
    showAnswer(context, answer, () => {
      const node = readNode(answer.node);
      return `Uploaded ${node.name} (${node.id}, ${writeSize(node.size)})\n`;
    });
  },
};
