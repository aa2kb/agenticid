import type { DriveNode } from "@/lib/api/operations";

import { request } from "../../api/request";
import { DRIVE_ARGUMENT, NODE_ARGUMENT } from "../../drive/drive-arguments";
import { readDriveId } from "../../drive/read-drive-id";
import { readNode } from "../../drive/read-node";
import { readArgument } from "../../flags/read-argument";
import { drawCard } from "../../output/draw-card";
import { showAnswer } from "../../output/show-answer";
import { writeDate } from "../../output/write-date";
import { writeSize } from "../../output/write-size";
import type { Command } from "../../types";

function describeNode({
  name,
  id,
  kind,
  contentType,
  size,
  updatedAt,
}: NonNullable<DriveNode>): string {
  return drawCard({
    heading: name,
    fields: [
      ["Id", id],
      ["Kind", kind],
      ["Type", contentType ?? ""],
      ["Size", writeSize(size)],
      ["Updated", writeDate(updatedAt)],
    ],
  });
}

/** `agenticid drive info`. */
export const driveInfo: Command = {
  path: ["drive", "info"],
  summary: "Show one file's or folder's details",
  example: "agenticid drive info Research nd_abc123",
  positionals: [DRIVE_ARGUMENT, NODE_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/drives/{id}/files/{nodeId}", {
      path: { id: await readDriveId(context), nodeId: readArgument(context, 1) },
    });
    showAnswer(context, answer, () => describeNode(readNode(answer.node)));
  },
};
