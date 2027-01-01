import type { DriveListing, DriveNode } from "@/lib/api/operations";

import { request } from "../../api/request";
import { DRIVE_ARGUMENT, FOLDER_PAGE_FLAGS } from "../../drive/drive-arguments";
import { readDriveId } from "../../drive/read-drive-id";
import { readNode } from "../../drive/read-node";
import { readPage } from "../../flags/read-page";
import { readText } from "../../flags/read-text";
import { describeNextPage } from "../../output/describe-next-page";
import { drawList } from "../../output/draw-list";
import { showAnswer } from "../../output/show-answer";
import { writeDate } from "../../output/write-date";
import { writeSize } from "../../output/write-size";
import type { Command } from "../../types";

const HEADER = ["ID", "KIND", "NAME", "SIZE", "UPDATED"];

function drawNode(item: DriveNode): string[] {
  const { id, kind, name, size, updatedAt } = readNode(item);
  return [id, kind, name, writeSize(size), writeDate(updatedAt)];
}

function drawFolder(folder: DriveListing): string {
  const path = folder.path.map((item) => readNode(item).name).join("/");
  const rows = folder.items.map((item) => drawNode(item));
  const list = drawList({ rows, header: HEADER, empty: "Empty" });
  return `/${path}\n${list}${describeNextPage(folder)}`;
}

/** `agenticid drive ls`. */
export const driveLs: Command = {
  path: ["drive", "ls"],
  summary: "List the folders and files of a folder, or of the drive's root",
  example: "agenticid drive ls Research --parent nd_abc123 --q report",
  positionals: [DRIVE_ARGUMENT],
  flags: [
    { name: "parent", type: "string", description: "A folder id; leave it out for the root" },
    {
      name: "q",
      type: "string",
      description: "Keep the names that contain this text, in this folder only",
    },
    ...FOLDER_PAGE_FLAGS,
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/drives/{id}/nodes", {
      path: { id: await readDriveId(context) },
      query: {
        parent: readText(context, "parent"),
        q: readText(context, "q"),
        ...readPage(context),
      },
    });
    showAnswer(context, answer, () => drawFolder(answer));
  },
};
